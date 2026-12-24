package ludo

import (
	"crypto/rand"
	"math/big"
	"sync"
	"time"
)

const (
	TokensPerPlayer = 4
	HomeProgress    = 57
	TrackLength     = 52
)

type Token struct {
	Progress int `json:"progress"`
}

type Player struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	StartSquare int     `json:"start_position"`
	Tokens      []Token `json:"tokens"`
}

type State struct {
	RoomID    string            `json:"room_id"`
	Status    string            `json:"status"`
	Players   map[string]Player `json:"players"`
	TurnID    string            `json:"turn_id"`
	Dice      int               `json:"dice,omitempty"`
	HasRolled bool              `json:"has_rolled"`
	WinnerID  string            `json:"winner_id,omitempty"`
	UpdatedAt int64             `json:"updated_at"`
}

type Room struct {
	mu       sync.Mutex
	state    State
	order    []string
	diceRoll func() (int, error)
}

func New(roomID, playerA, nameA, playerB, nameB string) *Room {
	return &Room{
		order: []string{playerA, playerB},
		diceRoll: func() (int, error) {
			n, err := rand.Int(rand.Reader, big.NewInt(6))
			if err != nil {
				return 0, err
			}
			return int(n.Int64()) + 1, nil
		},
		state: State{
			RoomID: roomID,
			Status: "playing",
			Players: map[string]Player{
				playerA: {ID: playerA, Name: nameA, StartSquare: 0, Tokens: tokensAtHome()},
				playerB: {ID: playerB, Name: nameB, StartSquare: TrackLength / 2, Tokens: tokensAtHome()},
			},
			TurnID:    playerA,
			UpdatedAt: time.Now().UnixMilli(),
		},
	}
}

func tokensAtHome() []Token {
	tokens := make([]Token, TokensPerPlayer)
	for i := range tokens {
		tokens[i].Progress = -1
	}
	return tokens
}

func (r *Room) Snapshot() State {
	r.mu.Lock()
	defer r.mu.Unlock()
	return cloneState(r.state)
}

func (r *Room) Contains(playerID string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	_, exists := r.state.Players[playerID]
	return exists
}

func (r *Room) Roll(playerID string) (State, bool, string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	die, err := r.diceRoll()
	if err != nil {
		return cloneState(r.state), false, "Could not roll the dice"
	}
	return r.roll(playerID, die)
}

func (r *Room) roll(playerID string, die int) (State, bool, string) {
	if r.state.Status != "playing" {
		return cloneState(r.state), false, "This game has ended"
	}
	if playerID != r.state.TurnID {
		return cloneState(r.state), false, "Wait for your turn"
	}
	if r.state.HasRolled {
		return cloneState(r.state), false, "Move a token before rolling again"
	}
	if die < 1 || die > 6 {
		return cloneState(r.state), false, "Invalid dice result"
	}
	r.state.Dice = die
	r.state.HasRolled = true
	r.state.UpdatedAt = time.Now().UnixMilli()
	if !hasLegalMove(r.state.Players[playerID], die) {
		r.state.HasRolled = false
		r.state.Dice = 0
		r.state.TurnID = r.nextPlayer(playerID)
	}
	return cloneState(r.state), true, ""
}

func (r *Room) Move(playerID string, tokenIndex int) (State, bool, string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.state.Status != "playing" {
		return cloneState(r.state), false, "This game has ended"
	}
	if playerID != r.state.TurnID {
		return cloneState(r.state), false, "Wait for your turn"
	}
	if !r.state.HasRolled {
		return cloneState(r.state), false, "Roll the dice first"
	}

	player := r.state.Players[playerID]
	if tokenIndex < 0 || tokenIndex >= len(player.Tokens) {
		return cloneState(r.state), false, "Invalid token"
	}
	token := &player.Tokens[tokenIndex]
	if token.Progress == -1 {
		if r.state.Dice != 6 {
			return cloneState(r.state), false, "A six is needed to leave the yard"
		}
		token.Progress = 0
	} else {
		nextProgress := token.Progress + r.state.Dice
		if nextProgress > HomeProgress {
			return cloneState(r.state), false, "The token needs an exact roll to reach home"
		}
		token.Progress = nextProgress
	}

	if token.Progress < TrackLength {
		r.captureOpponent(playerID, player.StartSquare, token.Progress)
	}
	r.state.Players[playerID] = player
	rolledSix := r.state.Dice == 6
	r.state.HasRolled = false
	r.state.Dice = 0
	if allHome(player.Tokens) {
		r.state.Status = "ended"
		r.state.WinnerID = playerID
	} else if !rolledSix {
		r.state.TurnID = r.nextPlayer(playerID)
	}
	r.state.UpdatedAt = time.Now().UnixMilli()
	return cloneState(r.state), true, ""
}

func (r *Room) nextPlayer(playerID string) string {
	if playerID == r.order[0] {
		return r.order[1]
	}
	return r.order[0]
}

func (r *Room) captureOpponent(playerID string, startPosition, progress int) {
	trackPosition := (startPosition + progress) % TrackLength
	if isSafeSquare(trackPosition) {
		return
	}
	opponentID := r.nextPlayer(playerID)
	opponent := r.state.Players[opponentID]
	opponentStart := opponent.StartSquare
	for i := range opponent.Tokens {
		token := &opponent.Tokens[i]
		if token.Progress >= 0 && token.Progress < TrackLength &&
			(opponentStart+token.Progress)%TrackLength == trackPosition {
			token.Progress = -1
		}
	}
	r.state.Players[opponentID] = opponent
}

func hasLegalMove(player Player, die int) bool {
	for _, token := range player.Tokens {
		if token.Progress == -1 && die == 6 {
			return true
		}
		if token.Progress >= 0 && token.Progress+die <= HomeProgress {
			return true
		}
	}
	return false
}

func allHome(tokens []Token) bool {
	for _, token := range tokens {
		if token.Progress != HomeProgress {
			return false
		}
	}
	return true
}

func isSafeSquare(position int) bool {
	switch position {
	case 0, 8, 13, 21, 26, 34, 39, 47:
		return true
	default:
		return false
	}
}

func cloneState(state State) State {
	copyState := state
	copyState.Players = make(map[string]Player, len(state.Players))
	for id, player := range state.Players {
		player.Tokens = append([]Token(nil), player.Tokens...)
		copyState.Players[id] = player
	}
	return copyState
}
