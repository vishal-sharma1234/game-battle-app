package room

import (
	"math/rand"
	"sync"
	"time"

	"game-battle-app/server/internal/models"
)

type CombatRoom struct {
	mu      sync.Mutex
	State   models.GameState
	Players map[string]bool
}

func New(roomID, playerA, nameA, playerB, nameB string) *CombatRoom {
	return &CombatRoom{
		Players: map[string]bool{playerA: true, playerB: true},
		State: models.GameState{
			RoomID:      roomID,
			Status:      "playing",
			CurrentTurn: playerA,
			Players: map[string]models.PlayerState{
				playerA: {ID: playerA, Name: nameA, HP: 100},
				playerB: {ID: playerB, Name: nameB, HP: 100},
			},
			BattleLog: []string{"The battle has begun!"},
			UpdatedAt: time.Now().UnixMilli(),
		},
	}
}

func (r *CombatRoom) Contains(playerID string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.Players[playerID]
}

func (r *CombatRoom) Snapshot() models.GameState {
	r.mu.Lock()
	defer r.mu.Unlock()
	copyState := r.State
	copyState.Players = make(map[string]models.PlayerState, len(r.State.Players))
	for id, player := range r.State.Players {
		copyState.Players[id] = player
	}
	copyState.BattleLog = append([]string(nil), r.State.BattleLog...)
	return copyState
}

func (r *CombatRoom) ApplyAction(playerID, action string) (models.GameState, bool, string) {
	r.mu.Lock()
	defer r.mu.Unlock()

	if r.State.Status != "playing" {
		return r.State, false, "This match has ended"
	}
	if r.State.CurrentTurn != playerID {
		return r.State, false, "Wait for your turn"
	}

	actor, exists := r.State.Players[playerID]
	if !exists {
		return r.State, false, "Unknown player"
	}

	var opponentID string
	for id := range r.State.Players {
		if id != playerID {
			opponentID = id
		}
	}
	target := r.State.Players[opponentID]
	message := ""

	switch action {
	case "attack":
		damage := 12 + rand.Intn(9)
		if target.Defending {
			damage = damage / 2
			target.Defending = false
		}
		target.HP -= damage
		if target.HP < 0 {
			target.HP = 0
		}
		message = actor.Name + " attacks for " + itoa(damage)
	case "defend":
		actor.Defending = true
		message = actor.Name + " braces for impact"
	case "heal":
		healed := 18
		if actor.HP+healed > 100 {
			healed = 100 - actor.HP
		}
		actor.HP += healed
		message = actor.Name + " heals for " + itoa(healed)
	default:
		return r.State, false, "Invalid action"
	}

	appendLog := func(text string) {
		r.State.BattleLog = append(r.State.BattleLog, text)
		if len(r.State.BattleLog) > 20 {
			r.State.BattleLog = r.State.BattleLog[len(r.State.BattleLog)-20:]
		}
	}

	r.State.Players[playerID] = actor
	r.State.Players[opponentID] = target
	appendLog(message)

	if target.HP == 0 {
		r.State.Status = "ended"
		r.State.WinnerID = playerID
		appendLog(actor.Name + " wins the match!")
	} else {
		r.State.CurrentTurn = opponentID
	}
	r.State.UpdatedAt = time.Now().UnixMilli()
	return r.State, true, ""
}

func itoa(value int) string {
	if value == 0 {
		return "0"
	}
	var digits [20]byte
	position := len(digits)
	for value > 0 {
		position--
		digits[position] = byte('0' + value%10)
		value /= 10
	}
	return string(digits[position:])
}
