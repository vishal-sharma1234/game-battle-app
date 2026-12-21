package room

import (
	"sync"
	"time"

	"game-battle-app/server/internal/models"
)

const runnerFinishDistance = 1000

type RunnerRoom struct {
	mu      sync.Mutex
	State   models.RunnerGameState
	Players map[string]bool
}

func NewRunnerRoom(roomID string, players []models.RunnerPlayerState) *RunnerRoom {
	state := models.RunnerGameState{
		RoomID: roomID,
		Status: "countdown",
		Players: make(map[string]models.RunnerPlayerState, len(players)),
		UpdatedAt: time.Now().UnixMilli(),
	}
	memberIDs := make(map[string]bool, len(players))
	for _, player := range players {
		player.Progress = 0
		player.Action = "run"
		state.Players[player.ID] = player
		memberIDs[player.ID] = true
	}
	return &RunnerRoom{State: state, Players: memberIDs}
}

func (r *RunnerRoom) Contains(playerID string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.Players[playerID]
}

func (r *RunnerRoom) Snapshot() models.RunnerGameState {
	r.mu.Lock()
	defer r.mu.Unlock()
	copyState := r.State
	copyState.Players = make(map[string]models.RunnerPlayerState, len(r.State.Players))
	for id, player := range r.State.Players {
		copyState.Players[id] = player
	}
	return copyState
}

func (r *RunnerRoom) Start() models.RunnerGameState {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.State.Status == "countdown" {
		r.State.Status = "racing"
		r.State.UpdatedAt = time.Now().UnixMilli()
	}
	return r.snapshotLocked()
}

func (r *RunnerRoom) ApplyInput(playerID, action string) (models.RunnerGameState, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.State.Status != "racing" || !r.Players[playerID] {
		return r.snapshotLocked(), false
	}
	switch action {
	case "run", "jump", "slide":
	default:
		return r.snapshotLocked(), false
	}
	player := r.State.Players[playerID]
	player.Action = action
	r.State.Players[playerID] = player
	r.State.UpdatedAt = time.Now().UnixMilli()
	return r.snapshotLocked(), true
}

// Advance is called by the server tick. Client-reported progress is never trusted.
func (r *RunnerRoom) Advance(distance int) models.RunnerGameState {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.State.Status != "racing" {
		return r.snapshotLocked()
	}
	for id, player := range r.State.Players {
		if player.Finished {
			continue
		}
		if distance < 1 {
			distance = 1
		}
		player.Progress += distance
		if player.Progress >= runnerFinishDistance {
			player.Progress = runnerFinishDistance
			player.Finished = true
			if r.State.WinnerID == "" {
				r.State.WinnerID = id
			}
		}
		r.State.Players[id] = player
	}
	allFinished := true
	for _, player := range r.State.Players {
		if !player.Finished {
			allFinished = false
			break
		}
	}
	if allFinished || r.State.WinnerID != "" {
		r.State.Status = "ended"
	}
	r.State.UpdatedAt = time.Now().UnixMilli()
	return r.snapshotLocked()
}

func (r *RunnerRoom) snapshotLocked() models.RunnerGameState {
	copyState := r.State
	copyState.Players = make(map[string]models.RunnerPlayerState, len(r.State.Players))
	for id, player := range r.State.Players {
		copyState.Players[id] = player
	}
	return copyState
}
