package hub

import (
	"context"
	"encoding/json"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"go.uber.org/zap"

	"game-battle-app/server/internal/matchmaking"
	"game-battle-app/server/internal/models"
	"game-battle-app/server/internal/room"
)

type Event struct {
	ClientID string
	Message  models.Envelope
}

type Client struct {
	ID string
	Name string
	Conn *websocket.Conn
	Send chan []byte
	writeMu sync.Mutex
}

func (c *Client) Emit(messageType string, payload any) {
	payloadData, err := json.Marshal(payload)
	if err != nil { return }
	data, err := json.Marshal(models.Envelope{Type: messageType, Payload: payloadData})
	if err != nil { return }
	select { case c.Send <- data: default: }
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
	mu sync.RWMutex
	clients map[string]*Client
	rooms map[string]*room.CombatRoom
	runnerRooms map[string]*room.RunnerRoom
	queue matchmaking.Queue
	runnerQueue matchmaking.Queue
	events chan Event
	store Store
	logger *zap.Logger
}

func New(store Store, logger *zap.Logger) *Hub {
	return &Hub{
		clients: make(map[string]*Client),
		rooms: make(map[string]*room.CombatRoom),
		runnerRooms: make(map[string]*room.RunnerRoom),
		events: make(chan Event, 256),
		store: store,
		logger: logger,
	}
}
func (h *Hub) Register(client *Client) {
	h.mu.Lock(); h.clients[client.ID] = client; h.mu.Unlock()
	go h.writePump(client)
	go h.readPump(client)
}
func (h *Hub) Run() { for event := range h.events { h.handle(event) } }
func (h *Hub) HandleEvent(event Event) {
	select { case h.events <- event: default: h.logger.Warn("hub event queue is full") }
}

func (h *Hub) handle(event Event) {
	client := h.getClient(event.ClientID)
	if client == nil { return }
	switch event.Message.Type {
	case models.JoinQueue:
		h.runnerQueue.Leave(client.ID)
		var payload models.JoinPayload
		if len(event.Message.Payload) > 0 { _ = json.Unmarshal(event.Message.Payload, &payload) }
		if payload.PlayerName == "" { payload.PlayerName = "Fighter" }
		client.Name = payload.PlayerName
		if h.store != nil { _ = h.store.SavePresence(context.Background(), client.ID, client.Name) }
		opponent, matched := h.queue.Join(matchmaking.QueuePlayer{ID: client.ID, Name: client.Name})
		if matched { h.createMatch(client, opponent) }
	case models.LeaveQueue:
		h.queue.Leave(client.ID)
	case models.PlayerAction:
		var payload models.ActionPayload
		if len(event.Message.Payload) == 0 || json.Unmarshal(event.Message.Payload, &payload) != nil {
			client.Error("Invalid action payload"); return
		}
		h.applyAction(client.ID, payload.Action)
	case models.JoinRunnerQueue:
		h.queue.Leave(client.ID)
		var payload models.JoinPayload
		if len(event.Message.Payload) > 0 { _ = json.Unmarshal(event.Message.Payload, &payload) }
		if payload.PlayerName == "" { payload.PlayerName = "Runner" }
		client.Name = payload.PlayerName
		opponent, matched := h.runnerQueue.Join(matchmaking.QueuePlayer{ID: client.ID, Name: client.Name})
		if matched { h.createRunnerMatch(client, opponent) }
	case models.LeaveRunnerQueue:
		h.runnerQueue.Leave(client.ID)
	case models.RunnerInput:
		var payload models.RunnerInputPayload
		if len(event.Message.Payload) == 0 || json.Unmarshal(event.Message.Payload, &payload) != nil {
			client.Error("Invalid runner input"); return
		}
		h.applyRunnerInput(client.ID, payload.Action)
	}
}

func (h *Hub) createMatch(playerA *Client, opponent matchmaking.QueuePlayer) {
	playerB := h.getClient(opponent.ID)
	if playerB == nil { return }
	roomID := "room-" + randomHex(8)
	combat := room.New(roomID, playerA.ID, playerA.Name, playerB.ID, playerB.Name)
	h.mu.Lock(); h.rooms[roomID] = combat; h.mu.Unlock()
	state := combat.Snapshot()
	playerA.Emit(models.MatchFound, models.MatchPayload{RoomID: roomID, PlayerID: playerA.ID, OpponentID: playerB.ID, OpponentName: playerB.Name})
	playerB.Emit(models.MatchFound, models.MatchPayload{RoomID: roomID, PlayerID: playerB.ID, OpponentID: playerA.ID, OpponentName: playerA.Name})
	h.broadcastState(combat, state)
}

func (h *Hub) createRunnerMatch(playerA *Client, opponent matchmaking.QueuePlayer) {
	playerB := h.getClient(opponent.ID)
	if playerB == nil { return }
	roomID := "runner-" + randomHex(8)
	race := room.NewRunnerRoom(roomID, []models.RunnerPlayerState{
		{ID: playerA.ID, Name: playerA.Name},
		{ID: playerB.ID, Name: playerB.Name},
	})
	h.mu.Lock(); h.runnerRooms[roomID] = race; h.mu.Unlock()
	playerA.Emit(models.RunnerMatchFound, models.RunnerMatchPayload{RoomID: roomID, PlayerID: playerA.ID, OpponentID: playerB.ID, OpponentName: playerB.Name})
	playerB.Emit(models.RunnerMatchFound, models.RunnerMatchPayload{RoomID: roomID, PlayerID: playerB.ID, OpponentID: playerA.ID, OpponentName: playerA.Name})
	h.broadcastRunner(race, race.Snapshot())
	go h.runRace(roomID, race)
}

func (h *Hub) runRace(roomID string, race *room.RunnerRoom) {
	time.Sleep(3 * time.Second)
	state := race.Start()
	h.broadcastRunner(race, state)
	ticker := time.NewTicker(100 * time.Millisecond)
	defer ticker.Stop()
	for range ticker.C {
		state = race.Advance(5)
		h.broadcastRunner(race, state)
		if state.Status == "ended" {
			for id := range race.Players {
				if client := h.getClient(id); client != nil {
					result := "defeat"
					if id == state.WinnerID { result = "victory" }
					client.Emit(models.RunnerMatchEnd, map[string]string{"result": result, "winner_id": state.WinnerID})
				}
			}
			h.mu.Lock(); delete(h.runnerRooms, roomID); h.mu.Unlock()
			return
		}
	}
}

func (h *Hub) applyRunnerInput(playerID, action string) {
	race := h.findRunnerRoom(playerID)
	if race == nil { return }
	state, ok := race.ApplyInput(playerID, action)
	if !ok {
		if client := h.getClient(playerID); client != nil { client.Error("Runner is not active or input is invalid") }
		return
	}
	h.broadcastRunner(race, state)
}

func (h *Hub) broadcastRunner(race *room.RunnerRoom, state models.RunnerGameState) {
	for id := range race.Players {
		if client := h.getClient(id); client != nil { client.Emit(models.RunnerStateUpdate, state) }
	}
}

func (h *Hub) applyAction(playerID, action string) {
	combat := h.findRoom(playerID)
	if combat == nil { return }
	state, ok, message := combat.ApplyAction(playerID, action)
	if !ok {
		if player := h.getClient(playerID); player != nil { player.Error(message) }
		return
	}
	if h.store != nil {
		ctx := context.Background()
		_ = h.store.SaveMatch(ctx, state)
		for _, player := range state.Players { _ = h.store.SavePlayer(ctx, player) }
	}
	h.broadcastState(combat, state)
	if state.Status == "ended" {
		h.mu.RLock(); roomCopy := h.rooms[state.RoomID]; h.mu.RUnlock()
		if roomCopy != nil {
			for id := range roomCopy.Players {
				if client := h.getClient(id); client != nil {
					result := "defeat"
					if id == state.WinnerID { result = "victory" }
					client.Emit(models.MatchEnd, map[string]any{"result": result, "winner_id": state.WinnerID})
				}
			}
		}
	}
}
func (h *Hub) broadcastState(combat *room.CombatRoom, state models.GameState) {
	for id := range combat.Players { if client := h.getClient(id); client != nil { client.Emit(models.StateUpdate, state) } }
}
func (h *Hub) findRoom(playerID string) *room.CombatRoom {
	h.mu.RLock(); defer h.mu.RUnlock()
	for _, combat := range h.rooms { if combat.Contains(playerID) { return combat } }
	return nil
}
func (h *Hub) findRunnerRoom(playerID string) *room.RunnerRoom {
	h.mu.RLock(); defer h.mu.RUnlock()
	for _, race := range h.runnerRooms { if race.Contains(playerID) { return race } }
	return nil
}
func (h *Hub) getClient(id string) *Client { h.mu.RLock(); defer h.mu.RUnlock(); return h.clients[id] }

func (h *Hub) unregister(client *Client) {
	h.queue.Leave(client.ID)
	h.runnerQueue.Leave(client.ID)
	var combat *room.CombatRoom
	var race *room.RunnerRoom
	h.mu.Lock()
	delete(h.clients, client.ID)
	for roomID, candidate := range h.rooms {
		if candidate.Contains(client.ID) { combat = candidate; delete(h.rooms, roomID); break }
	}
	for roomID, candidate := range h.runnerRooms {
		if candidate.Contains(client.ID) { race = candidate; delete(h.runnerRooms, roomID); break }
	}
	h.mu.Unlock()
	if h.store != nil { _ = h.store.RemovePresence(context.Background(), client.ID) }
	if combat != nil {
		for id := range combat.Players {
			if id != client.ID { if opponent := h.getClient(id); opponent != nil { opponent.Emit(models.OpponentGone, map[string]string{"player_name": client.Name}) } }
		}
	}
	if race != nil {
		state := race.Forfeit(client.ID)
		h.broadcastRunner(race, state)
		for id := range race.Players {
			if id != client.ID { if opponent := h.getClient(id); opponent != nil { opponent.Emit(models.OpponentGone, map[string]string{"player_name": client.Name}) } }
		}
	}
}

func (h *Hub) readPump(client *Client) {
	defer func() { h.unregister(client); _ = client.Conn.Close() }()
	_ = client.Conn.SetReadDeadline(time.Now().Add(45 * time.Second))
	client.Conn.SetPongHandler(func(string) error { return client.Conn.SetReadDeadline(time.Now().Add(45 * time.Second)) })
	for {
		_, data, err := client.Conn.ReadMessage()
		if err != nil { return }
		var message models.Envelope
		if err := json.Unmarshal(data, &message); err != nil { client.Error("Invalid JSON message"); continue }
		h.HandleEvent(Event{ClientID: client.ID, Message: message})
	}
}
func (h *Hub) writePump(client *Client) {
	ticker := time.NewTicker(30 * time.Second)
	defer func() { ticker.Stop(); _ = client.Conn.Close() }()
	for {
		select {
		case data, ok := <-client.Send:
			if !ok { return }
			client.writeMu.Lock(); err := client.Conn.WriteMessage(websocket.TextMessage, data); client.writeMu.Unlock()
			if err != nil { return }
		case <-ticker.C:
			client.writeMu.Lock(); err := client.Conn.WriteControl(websocket.PingMessage, []byte("ping"), time.Now().Add(10*time.Second)); client.writeMu.Unlock()
			if err != nil { return }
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
