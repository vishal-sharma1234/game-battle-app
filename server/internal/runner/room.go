package runner

import (
	"sync"
	"time"

	"game-battle-app/server/internal/models"
)

const (
	TargetDistance       = 1000
	maxDistancePerSecond = 150
	distanceGrace        = 50
)

type Room struct {
	mu        sync.Mutex
	state     models.RunnerGameState
	startedAt time.Time
}

func New(roomID, playerA, nameA, playerB, nameB string) *Room {
	return &Room{
		startedAt: time.Now(),
		state: models.RunnerGameState{
			RoomID:         roomID,
			Status:         "playing",
			TargetDistance: TargetDistance,
			Players: map[string]models.RunnerPlayerState{
				playerA: {ID: playerA, Name: nameA},
				playerB: {ID: playerB, Name: nameB},
			},
			UpdatedAt: time.Now().UnixMilli(),
		},
	}
}

func (r *Room) Snapshot() models.RunnerGameState {
	r.mu.Lock()
	defer r.mu.Unlock()
	copyState := r.state
	copyState.Players = make(map[string]models.RunnerPlayerState, len(r.state.Players))
	for id, player := range r.state.Players {
		copyState.Players[id] = player
	}
	return copyState
}

func (r *Room) Contains(playerID string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	_, exists := r.state.Players[playerID]
	return exists
}

func (r *Room) Update(playerID string, distance int, finished bool) (models.RunnerGameState, bool, string) {
	r.mu.Lock()
	defer r.mu.Unlock()

	if r.state.Status != "playing" {
		return r.state, false, "This race has ended"
	}
	player, exists := r.state.Players[playerID]
	if !exists {
		return r.state, false, "Unknown player"
	}
	if player.Finished {
		return r.state, false, "Your race is already finished"
	}
	if distance < player.Distance || distance < 0 {
		return r.state, false, "Race distance cannot move backwards"
	}
	maxDistance := int(time.Since(r.startedAt).Seconds()*maxDistancePerSecond) + distanceGrace
	if distance > maxDistance {
		return r.state, false, "Race progress is faster than allowed"
	}

	player.Distance = distance
	player.Finished = finished || distance >= TargetDistance
	r.state.Players[playerID] = player

	if distance >= TargetDistance {
		r.state.Status = "ended"
		r.state.WinnerID = playerID
	} else if player.Finished && allPlayersFinished(r.state.Players) {
		r.state.Status = "ended"
		r.state.WinnerID = leadingPlayer(r.state.Players)
	}
	r.state.UpdatedAt = time.Now().UnixMilli()
	return snapshot(r.state), true, ""
}

func allPlayersFinished(players map[string]models.RunnerPlayerState) bool {
	for _, player := range players {
		if !player.Finished {
			return false
		}
	}
	return true
}

func leadingPlayer(players map[string]models.RunnerPlayerState) string {
	winnerID := ""
	bestDistance := -1
	for id, player := range players {
		if player.Distance > bestDistance {
			winnerID = id
			bestDistance = player.Distance
		}
	}
	return winnerID
}

func snapshot(state models.RunnerGameState) models.RunnerGameState {
	copyState := state
	copyState.Players = make(map[string]models.RunnerPlayerState, len(state.Players))
	for id, player := range state.Players {
		copyState.Players[id] = player
	}
	return copyState
}
