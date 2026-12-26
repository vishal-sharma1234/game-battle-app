package wallet

import (
	"context"
	"time"
)

type Transaction struct {
	ID        string    `json:"id"`
	Amount    int64     `json:"amount"`
	Reason    string    `json:"reason"`
	CreatedAt time.Time `json:"created_at"`
}

type Summary struct {
	UserID       string        `json:"user_id"`
	Name         string        `json:"name"`
	Balance      int64         `json:"balance"`
	Transactions []Transaction `json:"transactions"`
}

type LeaderboardEntry struct {
	UserID string `json:"user_id"`
	Name   string `json:"name"`
	Coins  int64  `json:"coins"`
}

type Store interface {
	RegisterUser(ctx context.Context, userID, name string) error
	GetWallet(ctx context.Context, userID string) (Summary, error)
	ClaimDaily(ctx context.Context, userID, day string) (int64, bool, error)
	AwardMatchWin(ctx context.Context, userID, matchID string) (int64, bool, error)
	Leaderboard(ctx context.Context, limit int64) ([]LeaderboardEntry, error)
}
