package ludo

import "testing"

func TestRollSixLeavesYardAndKeepsTurn(t *testing.T) {
	room := New("ludo", "one", "One", "two", "Two")
	room.diceRoll = func() (int, error) { return 6, nil }
	state, ok, message := room.Roll("one")
	if !ok {
		t.Fatalf("roll rejected: %s", message)
	}
	state, ok, message = room.Move("one", 0)
	if !ok {
		t.Fatalf("move rejected: %s", message)
	}
	if state.Players["one"].Tokens[0].Progress != 0 || state.TurnID != "one" {
		t.Fatalf("unexpected state after leaving yard: %#v", state)
	}
}

func TestPlayerMustRollSixToLeaveYard(t *testing.T) {
	room := New("ludo", "one", "One", "two", "Two")
	room.diceRoll = func() (int, error) { return 3, nil }
	state, ok, message := room.Roll("one")
	if !ok || state.TurnID != "two" || state.HasRolled {
		t.Fatalf("no-move roll should pass turn: %#v (%s)", state, message)
	}
}

func TestMoveMustBeLegalForCurrentTurn(t *testing.T) {
	room := New("ludo", "one", "One", "two", "Two")
	if _, ok, message := room.Move("one", 0); ok || message == "" {
		t.Fatal("expected move without a roll to be rejected")
	}
	if _, ok, message := room.Roll("two"); ok || message == "" {
		t.Fatal("expected opponent roll to be rejected")
	}
}
