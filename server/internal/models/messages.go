package models

import "encoding/json"

const (
	JoinQueue         = "JOIN_QUEUE"
	LeaveQueue        = "LEAVE_QUEUE"
	PlayerAction      = "PLAYER_ACTION"
	MatchFound        = "MATCH_FOUND"
	StateUpdate       = "STATE_UPDATE"
	MatchEnd          = "MATCH_END"
	OpponentGone      = "OPPONENT_DISCONNECTED"
	ErrorMessage      = "ERROR"
	RunnerStateUpdate = "RUNNER_STATE"
	RunnerProgress    = "RUNNER_PROGRESS"
	LudoStateUpdate   = "LUDO_STATE"
	LudoRoll          = "LUDO_ROLL"
	LudoMove          = "LUDO_MOVE"
)

type Envelope struct {
	Type    string          `json:"type"`
	Payload json.RawMessage `json:"payload,omitempty"`
}

type JoinPayload struct {
	PlayerName  string `json:"player_name"`
	GameMode    string `json:"game_mode,omitempty"`
	AccessToken string `json:"access_token"`
}

type ActionPayload struct {
	Action string `json:"action"`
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
	GameMode     string `json:"game_mode,omitempty"`
}

type RunnerProgressPayload struct {
	Distance int  `json:"distance"`
	Finished bool `json:"finished"`
}

type RunnerPlayerState struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Distance int    `json:"distance"`
	Finished bool   `json:"finished"`
}

type RunnerGameState struct {
	RoomID         string                       `json:"room_id"`
	Status         string                       `json:"status"`
	TargetDistance int                          `json:"target_distance"`
	Players        map[string]RunnerPlayerState `json:"players"`
	WinnerID       string                       `json:"winner_id,omitempty"`
	UpdatedAt      int64                        `json:"updated_at"`
}

type LudoRollPayload struct {
}

type LudoMovePayload struct {
	Token int `json:"token"`
}

type ErrorPayload struct {
	Message string `json:"message"`
}
