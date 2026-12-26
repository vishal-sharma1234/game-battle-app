package hub

import (
	"context"
	"encoding/json"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"go.uber.org/zap"

	"game-battle-app/server/internal/ludo"
	"game-battle-app/server/internal/matchmaking"
	"game-battle-app/server/internal/models"
	"game-battle-app/server/internal/room"
	"game-battle-app/server/internal/runner"
	"game-battle-app/server/internal/session"
	"game-battle-app/server/internal/wallet"
)

type Event struct {
	ClientID string
	Message  models.Envelope
}

type Client struct {
	ID     string
	Name   string
	UserID string
	Conn   *websocket.Conn
	Send   chan []byte

	writeMu sync.Mutex
}

func (c *Client) Emit(messageType string, payload any) {
	payloadData, err := json.Marshal(payload)
	if err != nil {
		return
	}
	data, err := json.Marshal(models.Envelope{Type: messageType, Payload: payloadData})
	if err != nil {
		return
	}
	select {
	case c.Send <- data:
	default:
	}
}

func (c *Client) Error(message string) {
	c.Emit(models.ErrorMessage, models.ErrorPayload{Message: message})
}

type Store interface {
	SavePresence(ctx context.Context, playerID, name string) error
	RemovePresence(ctx context.Context, playerID string) error
	SaveMatch(ctx context.Context, state models.GameState) error
	SavePlayer(ctx context.Context, player models.PlayerState) error
}

type Hub struct {
	mu       sync.RWMutex
	clients  map[string]*Client
	rooms    map[string]*room.CombatRoom
	races    map[string]*runner.Room
	ludos    map[string]*ludo.Room
	queues   map[string]*matchmaking.Queue
	events   chan Event
	store    Store
	logger   *zap.Logger
	sessions *session.Manager
}

func New(store Store, logger *zap.Logger, sessions *session.Manager) *Hub {
	return &Hub{
		clients: make(map[string]*Client),
		rooms:   make(map[string]*room.CombatRoom),
		races:   make(map[string]*runner.Room),
		ludos:   make(map[string]*ludo.Room),
		queues: map[string]*matchmaking.Queue{
			"combat": matchmaking.NewQueue(),
			"runner": matchmaking.NewQueue(),
			"ludo":   matchmaking.NewQueue(),
		},
		events:   make(chan Event, 256),
		store:    store,
		logger:   logger,
		sessions: sessions,
	}
}

func (h *Hub) Register(client *Client) {
	h.mu.Lock()
	h.clients[client.ID] = client
	h.mu.Unlock()
	go h.writePump(client)
	go h.readPump(client)
}

func (h *Hub) Run() {
	for event := range h.events {
		h.handle(event)
	}
}

func (h *Hub) HandleEvent(event Event) {
	select {
	case h.events <- event:
	default:
		h.logger.Warn("hub event queue is full")
	}
}

func (h *Hub) handle(event Event) {
	client := h.getClient(event.ClientID)
	if client == nil {
		return
	}

	switch event.Message.Type {
	case models.JoinQueue:
		var payload models.JoinPayload
		if len(event.Message.Payload) > 0 {
			_ = json.Unmarshal(event.Message.Payload, &payload)
		}
		userID, err := h.sessions.Verify(payload.AccessToken)
		if err != nil {
			client.Error("A valid guest session is required to play")
			return
		}
		client.UserID = userID
		if payload.PlayerName == "" {
			payload.PlayerName = "Fighter"
		}
		if len(payload.PlayerName) > 24 {
			payload.PlayerName = payload.PlayerName[:24]
		}
		client.Name = payload.PlayerName
		ctx := context.Background()
		if h.store != nil {
			_ = h.store.SavePresence(ctx, client.ID, client.Name)
		}
		if walletStore, ok := h.store.(wallet.Store); ok {
			if err := walletStore.RegisterUser(ctx, userID, client.Name); err != nil {
				client.Error("Could not load your coin wallet")
				return
			}
		}
		gameMode := payload.GameMode
		if gameMode == "" {
			gameMode = "combat"
		}
		queue := h.queues[gameMode]
		if queue == nil {
			client.Error("Unknown game mode")
			return
		}
		opponent, matched := queue.Join(matchmaking.QueuePlayer{ID: client.ID, Name: client.Name})
		if matched {
			switch gameMode {
			case "runner":
				h.createRunnerMatch(client, opponent)
			case "ludo":
				h.createLudoMatch(client, opponent)
			default:
				h.createMatch(client, opponent)
			}
		}

	case models.LeaveQueue:
		for _, queue := range h.queues {
			queue.Leave(client.ID)
		}
		h.leaveRoom(client.ID, client.Name)

	case models.PlayerAction:
		var payload models.ActionPayload
		if len(event.Message.Payload) == 0 || json.Unmarshal(event.Message.Payload, &payload) != nil {
			client.Error("Invalid action payload")
			return
		}
		h.applyAction(client.ID, payload.Action)

	case models.RunnerProgress:
		var payload models.RunnerProgressPayload
		if len(event.Message.Payload) == 0 || json.Unmarshal(event.Message.Payload, &payload) != nil {
			client.Error("Invalid runner progress payload")
			return
		}
		h.applyRunnerProgress(client.ID, payload)

	case models.LudoRoll:
		h.applyLudoRoll(client.ID)

	case models.LudoMove:
		var payload models.LudoMovePayload
		if len(event.Message.Payload) == 0 || json.Unmarshal(event.Message.Payload, &payload) != nil {
			client.Error("Invalid Ludo move payload")
			return
		}
		h.applyLudoMove(client.ID, payload.Token)
	}
}

func (h *Hub) createMatch(playerA *Client, opponent matchmaking.QueuePlayer) {
	playerB := h.getClient(opponent.ID)
	if playerB == nil {
		return
	}
	roomID := "room-" + randomHex(8)
	combat := room.New(roomID, playerA.ID, playerA.Name, playerB.ID, playerB.Name)
	h.mu.Lock()
	h.rooms[roomID] = combat
	h.mu.Unlock()

	state := combat.Snapshot()
	playerA.Emit(models.MatchFound, models.MatchPayload{RoomID: roomID, PlayerID: playerA.ID, OpponentID: playerB.ID, OpponentName: playerB.Name, GameMode: "combat"})
	playerB.Emit(models.MatchFound, models.MatchPayload{RoomID: roomID, PlayerID: playerB.ID, OpponentID: playerA.ID, OpponentName: playerA.Name, GameMode: "combat"})
	h.broadcastState(combat, state)
}

func (h *Hub) createRunnerMatch(playerA *Client, opponent matchmaking.QueuePlayer) {
	playerB := h.getClient(opponent.ID)
	if playerB == nil {
		return
	}
	roomID := "race-" + randomHex(8)
	race := runner.New(roomID, playerA.ID, playerA.Name, playerB.ID, playerB.Name)
	h.mu.Lock()
	h.races[roomID] = race
	h.mu.Unlock()
	playerA.Emit(models.MatchFound, models.MatchPayload{RoomID: roomID, PlayerID: playerA.ID, OpponentID: playerB.ID, OpponentName: playerB.Name, GameMode: "runner"})
	playerB.Emit(models.MatchFound, models.MatchPayload{RoomID: roomID, PlayerID: playerB.ID, OpponentID: playerA.ID, OpponentName: playerA.Name, GameMode: "runner"})
	h.broadcastRunnerState(race, race.Snapshot())
}

func (h *Hub) createLudoMatch(playerA *Client, opponent matchmaking.QueuePlayer) {
	playerB := h.getClient(opponent.ID)
	if playerB == nil {
		return
	}
	roomID := "ludo-" + randomHex(8)
	game := ludo.New(roomID, playerA.ID, playerA.Name, playerB.ID, playerB.Name)
	h.mu.Lock()
	h.ludos[roomID] = game
	h.mu.Unlock()
	playerA.Emit(models.MatchFound, models.MatchPayload{RoomID: roomID, PlayerID: playerA.ID, OpponentID: playerB.ID, OpponentName: playerB.Name, GameMode: "ludo"})
	playerB.Emit(models.MatchFound, models.MatchPayload{RoomID: roomID, PlayerID: playerB.ID, OpponentID: playerA.ID, OpponentName: playerA.Name, GameMode: "ludo"})
	h.broadcastLudoState(game, game.Snapshot())
}

func (h *Hub) applyRunnerProgress(playerID string, payload models.RunnerProgressPayload) {
	race := h.findRunnerRoom(playerID)
	if race == nil {
		if player := h.getClient(playerID); player != nil {
			player.Error("You are not in a runner race")
		}
		return
	}
	state, ok, message := race.Update(playerID, payload.Distance, payload.Finished)
	if !ok {
		if player := h.getClient(playerID); player != nil {
			player.Error(message)
		}
		return
	}
	h.broadcastRunnerState(race, state)
	if state.Status == "ended" {
		h.emitMatchResults(state.RoomID, state.WinnerID)
	}
}

func (h *Hub) applyLudoRoll(playerID string) {
	game := h.findLudoRoom(playerID)
	if game == nil {
		if player := h.getClient(playerID); player != nil {
			player.Error("You are not in a Ludo game")
		}
		return
	}
	state, ok, message := game.Roll(playerID)
	if !ok {
		if player := h.getClient(playerID); player != nil {
			player.Error(message)
		}
		return
	}
	h.broadcastLudoState(game, state)
	if state.Status == "ended" {
		h.emitMatchResults(state.RoomID, state.WinnerID)
	}
}

func (h *Hub) applyLudoMove(playerID string, token int) {
	game := h.findLudoRoom(playerID)
	if game == nil {
		if player := h.getClient(playerID); player != nil {
			player.Error("You are not in a Ludo game")
		}
		return
	}
	state, ok, message := game.Move(playerID, token)
	if !ok {
		if player := h.getClient(playerID); player != nil {
			player.Error(message)
		}
		return
	}
	h.broadcastLudoState(game, state)
	if state.Status == "ended" {
		h.emitMatchResults(state.RoomID, state.WinnerID)
	}
}

func (h *Hub) emitMatchResults(roomID, winnerID string) {
	h.mu.RLock()
	combat := h.rooms[roomID]
	race := h.races[roomID]
	game := h.ludos[roomID]
	h.mu.RUnlock()
	playerIDs := make([]string, 0, 2)
	switch {
	case combat != nil:
		for id := range combat.Players {
			playerIDs = append(playerIDs, id)
		}
	case race != nil:
		for id := range race.Snapshot().Players {
			playerIDs = append(playerIDs, id)
		}
	case game != nil:
		for id := range game.Snapshot().Players {
			playerIDs = append(playerIDs, id)
		}
	}
	coinsAwarded := false
	var coinBalance int64
	if walletStore, ok := h.store.(wallet.Store); ok {
		if winner := h.getClient(winnerID); winner != nil && winner.UserID != "" {
			balance, awarded, err := walletStore.AwardMatchWin(context.Background(), winner.UserID, roomID)
			if err != nil {
				h.logger.Error("could not award match coins", zap.String("room_id", roomID), zap.Error(err))
			} else if awarded {
				coinsAwarded = true
				coinBalance = balance
			}
		}
	}
	for _, id := range playerIDs {
		if client := h.getClient(id); client != nil {
			result := "defeat"
			if id == winnerID {
				result = "victory"
			}
			payload := map[string]any{"result": result, "winner_id": winnerID}
			if id == winnerID && coinsAwarded {
				payload["coins_awarded"] = 50
				payload["coin_balance"] = coinBalance
			}
			client.Emit(models.MatchEnd, payload)
		}
	}
}

func (h *Hub) broadcastRunnerState(race *runner.Room, state models.RunnerGameState) {
	for id := range state.Players {
		if client := h.getClient(id); client != nil {
			client.Emit(models.RunnerStateUpdate, state)
		}
	}
}

func (h *Hub) broadcastLudoState(game *ludo.Room, state ludo.State) {
	for id := range state.Players {
		if client := h.getClient(id); client != nil {
			client.Emit(models.LudoStateUpdate, state)
		}
	}
}

func (h *Hub) applyAction(playerID, action string) {
	combat := h.findRoom(playerID)
	if combat == nil {
		return
	}
	state, ok, message := combat.ApplyAction(playerID, action)
	if !ok {
		if player := h.getClient(playerID); player != nil {
			player.Error(message)
		}
		return
	}
	if h.store != nil {
		ctx := context.Background()
		_ = h.store.SaveMatch(ctx, state)
		for _, player := range state.Players {
			_ = h.store.SavePlayer(ctx, player)
		}
	}
	h.broadcastState(combat, state)
	if state.Status == "ended" {
		h.emitMatchResults(state.RoomID, state.WinnerID)
	}
}

func (h *Hub) broadcastState(combat *room.CombatRoom, state models.GameState) {
	for id := range combat.Players {
		if client := h.getClient(id); client != nil {
			client.Emit(models.StateUpdate, state)
		}
	}
}

func (h *Hub) findRoom(playerID string) *room.CombatRoom {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for _, combat := range h.rooms {
		if combat.Contains(playerID) {
			return combat
		}
	}
	return nil
}

func (h *Hub) findRunnerRoom(playerID string) *runner.Room {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for _, race := range h.races {
		if race.Contains(playerID) {
			return race
		}
	}
	return nil
}

func (h *Hub) findLudoRoom(playerID string) *ludo.Room {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for _, game := range h.ludos {
		if game.Contains(playerID) {
			return game
		}
	}
	return nil
}

func (h *Hub) getClient(id string) *Client {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.clients[id]
}

func (h *Hub) unregister(client *Client) {
	for _, queue := range h.queues {
		queue.Leave(client.ID)
	}
	var combat *room.CombatRoom
	var race *runner.Room
	var ludoGame *ludo.Room
	h.mu.Lock()
	delete(h.clients, client.ID)
	for roomID, candidate := range h.rooms {
		if candidate.Contains(client.ID) {
			combat = candidate
			delete(h.rooms, roomID)
			break
		}
	}
	for roomID, candidate := range h.races {
		if candidate.Contains(client.ID) {
			race = candidate
			delete(h.races, roomID)
			break
		}
	}
	for roomID, candidate := range h.ludos {
		if candidate.Contains(client.ID) {
			ludoGame = candidate
			delete(h.ludos, roomID)
			break
		}
	}
	h.mu.Unlock()

	if h.store != nil {
		_ = h.store.RemovePresence(context.Background(), client.ID)
	}
	var opponentIDs []string
	if combat != nil {
		for id := range combat.Players {
			opponentIDs = append(opponentIDs, id)
		}
	}
	if race != nil {
		for id := range race.Snapshot().Players {
			opponentIDs = append(opponentIDs, id)
		}
	}
	if ludoGame != nil {
		for id := range ludoGame.Snapshot().Players {
			opponentIDs = append(opponentIDs, id)
		}
	}
	for _, id := range opponentIDs {
		if id != client.ID {
			if opponent := h.getClient(id); opponent != nil {
				opponent.Emit(models.OpponentGone, map[string]string{"player_name": client.Name})
			}
		}
	}
}

func (h *Hub) leaveRoom(playerID, playerName string) {
	var combat *room.CombatRoom
	var race *runner.Room
	var game *ludo.Room
	h.mu.Lock()
	for roomID, candidate := range h.rooms {
		if candidate.Contains(playerID) {
			combat = candidate
			delete(h.rooms, roomID)
			break
		}
	}
	for roomID, candidate := range h.races {
		if candidate.Contains(playerID) {
			race = candidate
			delete(h.races, roomID)
			break
		}
	}
	for roomID, candidate := range h.ludos {
		if candidate.Contains(playerID) {
			game = candidate
			delete(h.ludos, roomID)
			break
		}
	}
	h.mu.Unlock()

	var opponentIDs []string
	if combat != nil {
		for id := range combat.Players {
			opponentIDs = append(opponentIDs, id)
		}
	}
	if race != nil {
		for id := range race.Snapshot().Players {
			opponentIDs = append(opponentIDs, id)
		}
	}
	if game != nil {
		for id := range game.Snapshot().Players {
			opponentIDs = append(opponentIDs, id)
		}
	}
	for _, id := range opponentIDs {
		if id != playerID {
			if opponent := h.getClient(id); opponent != nil {
				opponent.Emit(models.OpponentGone, map[string]string{"player_name": playerName})
			}
		}
	}
}

func (h *Hub) readPump(client *Client) {
	defer func() {
		h.unregister(client)
		_ = client.Conn.Close()
	}()
	_ = client.Conn.SetReadDeadline(time.Now().Add(45 * time.Second))
	client.Conn.SetPongHandler(func(string) error {
		return client.Conn.SetReadDeadline(time.Now().Add(45 * time.Second))
	})
	for {
		_, data, err := client.Conn.ReadMessage()
		if err != nil {
			return
		}
		var message models.Envelope
		if err := json.Unmarshal(data, &message); err != nil {
			client.Error("Invalid JSON message")
			continue
		}
		h.HandleEvent(Event{ClientID: client.ID, Message: message})
	}
}

func (h *Hub) writePump(client *Client) {
	ticker := time.NewTicker(30 * time.Second)
	defer func() {
		ticker.Stop()
		_ = client.Conn.Close()
	}()
	for {
		select {
		case data, ok := <-client.Send:
			if !ok {
				return
			}
			client.writeMu.Lock()
			err := client.Conn.WriteMessage(websocket.TextMessage, data)
			client.writeMu.Unlock()
			if err != nil {
				return
			}
		case <-ticker.C:
			client.writeMu.Lock()
			err := client.Conn.WriteControl(websocket.PingMessage, []byte("ping"), time.Now().Add(10*time.Second))
			client.writeMu.Unlock()
			if err != nil {
				return
			}
		}
	}
}

func randomHex(bytes int) string {
	const hex = "0123456789abcdef"
	seed := time.Now().UnixNano()
	result := make([]byte, bytes)
	for i := range result {
		seed = (seed*6364136223846793005 + 1442695040888963407) & ((1 << 63) - 1)
		result[i] = hex[(seed>>int(i%4*8))%16]
	}
	return string(result)
}
