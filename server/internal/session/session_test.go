package session

import (
	"testing"
	"time"
)

func TestIssuedTokenVerifies(t *testing.T) {
	manager, err := New([]byte("0123456789abcdef0123456789abcdef"))
	if err != nil {
		t.Fatal(err)
	}
	userID, token, err := manager.Issue()
	if err != nil {
		t.Fatal(err)
	}
	got, err := manager.Verify(token)
	if err != nil || got != userID {
		t.Fatalf("token verification failed: id=%q err=%v", got, err)
	}
}

func TestTokenRejectsTamperingAndExpiry(t *testing.T) {
	manager, _ := New([]byte("0123456789abcdef0123456789abcdef"))
	_, token, _ := manager.Issue()
	if _, err := manager.Verify(token + "x"); err == nil {
		t.Fatal("expected tampered token to be rejected")
	}

	manager.now = func() time.Time { return time.Now().Add(31 * 24 * time.Hour) }
	if _, err := manager.Verify(token); err == nil {
		t.Fatal("expected expired token to be rejected")
	}
}
