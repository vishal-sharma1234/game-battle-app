package models

import "encoding/json"

const (
	JoinQueue    = "JOIN_QUEUE"
	LeaveQueue   = "LEAVE_QUEUE"
	PlayerAction = "PLAYER_ACTION"
	MatchFound   = "MATCH_FOUND"
	StateUpdate  = "STATE_UPDATE"
	MatchEnd     = "MATCH_END"
	OpponentGone = "OPPONENT_DISCONNECTED"
	ErrorMessage = "ERROR"

	JoinRunnerQueue   = "JOIN_RUNNER_QUEUE"
	LeaveRunnerQueue  = "LEAVE_RUNNER_QUEUE"
	RunnerMatchFound  = "RUNNER_MATCH_FOUND"
	RunnerInput       = "RUNNER_INPUT"
	RunnerStateUpdate = "RUNNER_STATE_UPDATE"
	RunnerMatchEnd    = "RUNNER_MATCH_END"
)

type Envelope struct {
	Type    string          `json:"type"`
	Payload json.RawMessage `json:"payload,omitempty"`
}

type JoinPayload struct {
	PlayerName string `json:"player_name"`
}

type ActionPayload struct {
	Action string `json:"action"`
}

type RunnerInputPayload struct {
	Action string `json:"action"`
}

type RunnerPlayerState struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Progress int    `json:"progress"`
	Action   string `json:"action"`
	Finished bool   `json:"finished"`
}

type RunnerGameState struct {
	RoomID    string                       `json:"room_id"`
	Status    string                       `json:"status"`
	Players   map[string]RunnerPlayerState `json:"players"`
	WinnerID  string                       `json:"winner_id,omitempty"`
	UpdatedAt int64                        `json:"updated_at"`
}

type RunnerMatchPayload struct {
	RoomID       string `json:"room_id"`
	PlayerID     string `json:"player_id"`
	OpponentID   string `json:"opponent_id"`
	OpponentName string `json:"opponent_name"`
}

type PlayerState struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	HP        int    `json:"hp"`
	Defending bool   `json:"defending"`
}

type GameState struct {
	RoomID      string                 `json:"room_id"`
	Status      string                 `json:"status"`
	CurrentTurn string                 `json:"current_turn"`
	Players     map[string]PlayerState `json:"players"`
	BattleLog   []string               `json:"battle_log"`
	WinnerID    string                 `json:"winner_id,omitempty"`
	UpdatedAt   int64                  `json:"updated_at"`
}

type MatchPayload struct {
	RoomID       string `json:"room_id"`
	PlayerID     string `json:"player_id"`
	OpponentID   string `json:"opponent_id"`
	OpponentName string `json:"opponent_name"`
}

type ErrorPayload struct {
	Message string `json:"message"`
}
