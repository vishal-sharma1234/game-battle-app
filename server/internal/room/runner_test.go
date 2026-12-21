package room

import (
	"testing"

	"game-battle-app/server/internal/models"
)

func newTestRunner() *RunnerRoom {
	return NewRunnerRoom("runner-test", []models.RunnerPlayerState{
		{ID: "p1", Name: "One"},
		{ID: "p2", Name: "Two"},
	})
}

func TestRunnerRoomCountdownAndInput(t *testing.T) {
	race := newTestRunner()
	if got := race.Snapshot().Status; got != "countdown" {
		t.Fatalf("initial status = %q, want countdown", got)
	}
	race.Start()
	if got := race.Snapshot().Status; got != "racing" {
		t.Fatalf("started status = %q, want racing", got)
	}
	if _, ok := race.ApplyInput("p1", "jump"); !ok {
		t.Fatal("expected valid jump input to be accepted")
	}
	if _, ok := race.ApplyInput("p1", "teleport"); ok {
		t.Fatal("expected invalid input to be rejected")
	}
}

func TestRunnerObstacleRequiresJump(t *testing.T) {
	race := newTestRunner()
	race.Start()
	for i := 0; i < 34; i++ {
		race.Advance(5)
	}
	before := race.Snapshot().Players["p1"].Progress
	race.Advance(5)
	after := race.Snapshot().Players["p1"].Progress
	if after != before {
		t.Fatalf("runner should be held at the hurdle without jump: before=%d after=%d", before, after)
	}
	race.ApplyInput("p1", "jump")
	race.Advance(5)
	if got := race.Snapshot().Players["p1"].Progress; got <= before {
		t.Fatalf("runner should pass hurdle after jump, progress=%d", got)
	}
}

func TestRunnerForfeitAwardsOpponent(t *testing.T) {
	race := newTestRunner()
	race.Start()
	state := race.Forfeit("p1")
	if state.Status != "ended" || state.WinnerID != "p2" {
		t.Fatalf("forfeit state = status %q winner %q, want ended/p2", state.Status, state.WinnerID)
	}
}
