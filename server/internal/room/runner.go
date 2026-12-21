package room

import (
	"sync"
	"time"

	"game-battle-app/server/internal/models"
)

const runnerFinishDistance = 1000

type RunnerRoom struct {
	mu sync.Mutex
	State models.RunnerGameState
	Players map[string]bool
}

func NewRunnerRoom(roomID string, players []models.RunnerPlayerState) *RunnerRoom {
	state := models.RunnerGameState{
		RoomID: roomID, Status: "countdown",
		Players: make(map[string]models.RunnerPlayerState, len(players)),
		UpdatedAt: time.Now().UnixMilli(),
	}
	memberIDs := make(map[string]bool, len(players))
	for _, player := range players {
		player.Progress, player.Action = 0, "run"
		state.Players[player.ID] = player
		memberIDs[player.ID] = true
	}
	return &RunnerRoom{State: state, Players: memberIDs}
}

func (r *RunnerRoom) Contains(playerID string) bool {
	r.mu.Lock(); defer r.mu.Unlock()
	return r.Players[playerID]
}
func (r *RunnerRoom) Snapshot() models.RunnerGameState {
	r.mu.Lock(); defer r.mu.Unlock()
	return r.snapshotLocked()
}
func (r *RunnerRoom) Start() models.RunnerGameState {
	r.mu.Lock(); defer r.mu.Unlock()
	if r.State.Status == "countdown" {
		r.State.Status = "racing"
		r.State.UpdatedAt = time.Now().UnixMilli()
	}
	return r.snapshotLocked()
}
func (r *RunnerRoom) ApplyInput(playerID, action string) (models.RunnerGameState, bool) {
	r.mu.Lock(); defer r.mu.Unlock()
	if r.State.Status != "racing" || !r.Players[playerID] { return r.snapshotLocked(), false }
	switch action { case "run", "jump", "slide": default: return r.snapshotLocked(), false }
	player := r.State.Players[playerID]
	player.Action = action
	r.State.Players[playerID] = player
	r.State.UpdatedAt = time.Now().UnixMilli()
	return r.snapshotLocked(), true
}

// Forfeit ends the race when a player disconnects.
func (r *RunnerRoom) Forfeit(playerID string) models.RunnerGameState {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.State.Status != "ended" && r.Players[playerID] {
		for id := range r.Players {
			if id != playerID { r.State.WinnerID = id; break }
		}
		r.State.Status = "ended"
		r.State.UpdatedAt = time.Now().UnixMilli()
	}
	return r.snapshotLocked()
}

// Advance simulates a server-authoritative track. Each lane has obstacles at fixed
// distances; jump is required at 200/600 and slide at 400/800.
func (r *RunnerRoom) Advance(distance int) models.RunnerGameState {
	r.mu.Lock(); defer r.mu.Unlock()
	if r.State.Status != "racing" { return r.snapshotLocked() }
	if distance < 1 { distance = 1 }
	for id, player := range r.State.Players {
		if player.Finished { continue }
		next := player.Progress + distance
		for _, obstacle := range []struct{ at int; action string }{
			{200, "jump"}, {400, "slide"}, {600, "jump"}, {800, "slide"},
		} {
			if player.Progress < obstacle.at+30 && next >= obstacle.at-30 && player.Action != obstacle.action {
				next -= 35 // a missed obstacle costs track distance
			}
		}
		if next < player.Progress { next = player.Progress }
		player.Progress = next
		if player.Progress >= runnerFinishDistance {
			player.Progress = runnerFinishDistance
			player.Finished = true
			if r.State.WinnerID == "" { r.State.WinnerID = id }
		}
		r.State.Players[id] = player
	}
	allFinished := true
	for _, player := range r.State.Players { if !player.Finished { allFinished = false; break } }
	if allFinished || r.State.WinnerID != "" { r.State.Status = "ended" }
	r.State.UpdatedAt = time.Now().UnixMilli()
	return r.snapshotLocked()
}
func (r *RunnerRoom) snapshotLocked() models.RunnerGameState {
	copyState := r.State
	copyState.Players = make(map[string]models.RunnerPlayerState, len(r.State.Players))
	for id, player := range r.State.Players { copyState.Players[id] = player }
	return copyState
}
