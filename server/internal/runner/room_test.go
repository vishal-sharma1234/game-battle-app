package runner

import (
	"testing"
	"time"
)

func TestProgressCannotMoveBackwards(t *testing.T) {
	room := New("race", "one", "One", "two", "Two")
	room.startedAt = time.Now().Add(-time.Second)
	if _, ok, _ := room.Update("one", 100, false); !ok {
		t.Fatal("expected valid progress")
	}
	if _, ok, message := room.Update("one", 90, false); ok || message == "" {
		t.Fatal("expected backwards progress to be rejected")
	}
}

func TestRaceWinnerIsFirstToTarget(t *testing.T) {
	room := New("race", "one", "One", "two", "Two")
	room.startedAt = time.Now().Add(-10 * time.Second)
	state, ok, message := room.Update("one", TargetDistance, true)
	if !ok {
		t.Fatalf("expected finish to be accepted: %s", message)
	}
	if state.Status != "ended" || state.WinnerID != "one" {
		t.Fatalf("expected player one to win, got %#v", state)
	}
}

func TestProgressIsRateLimitedByServerTime(t *testing.T) {
	room := New("race", "one", "One", "two", "Two")
	if _, ok, message := room.Update("one", 1000, true); ok || message == "" {
		t.Fatal("expected impossible progress to be rejected")
	}
}
