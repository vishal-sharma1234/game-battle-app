package redisstore

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"time"

	"game-battle-app/server/internal/models"
	"game-battle-app/server/internal/wallet"

	"github.com/redis/go-redis/v9"
)

type Store struct {
	client *redis.Client
}

func New(addr string) (*Store, error) {
	client := redis.NewClient(&redis.Options{Addr: addr})
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := client.Ping(ctx).Err(); err != nil {
		return nil, err
	}
	return &Store{client: client}, nil
}

func (s *Store) SavePresence(ctx context.Context, playerID, name string) error {
	return s.client.Set(ctx, "presence:"+playerID, name, 2*time.Minute).Err()
}

func (s *Store) RemovePresence(ctx context.Context, playerID string) error {
	return s.client.Del(ctx, "presence:"+playerID).Err()
}

func (s *Store) SaveMatch(ctx context.Context, state models.GameState) error {
	data, err := json.Marshal(state)
	if err != nil {
		return err
	}
	return s.client.Set(ctx, "match:"+state.RoomID, data, 24*time.Hour).Err()
}

func (s *Store) SavePlayer(ctx context.Context, player models.PlayerState) error {
	data, err := json.Marshal(player)
	if err != nil {
		return err
	}
	return s.client.Set(ctx, fmt.Sprintf("player:%s", player.ID), data, 24*time.Hour).Err()
}

func (s *Store) RegisterUser(ctx context.Context, userID, name string) error {
	pipe := s.client.Pipeline()
	pipe.HSet(ctx, "wallet:"+userID, "name", name)
	pipe.HSetNX(ctx, "wallet:"+userID, "coins", 0)
	_, err := pipe.Exec(ctx)
	return err
}

func (s *Store) GetWallet(ctx context.Context, userID string) (wallet.Summary, error) {
	values, err := s.client.HGetAll(ctx, "wallet:"+userID).Result()
	if err != nil {
		return wallet.Summary{}, err
	}
	balance, err := strconv.ParseInt(values["coins"], 10, 64)
	if err != nil && values["coins"] != "" {
		return wallet.Summary{}, err
	}
	rawTransactions, err := s.client.LRange(ctx, "ledger:"+userID, 0, 9).Result()
	if err != nil {
		return wallet.Summary{}, err
	}
	transactions := make([]wallet.Transaction, 0, len(rawTransactions))
	for _, raw := range rawTransactions {
		var transaction wallet.Transaction
		if err := json.Unmarshal([]byte(raw), &transaction); err != nil {
			return wallet.Summary{}, fmt.Errorf("decode wallet transaction: %w", err)
		}
		transactions = append(transactions, transaction)
	}
	return wallet.Summary{
		UserID:       userID,
		Name:         values["name"],
		Balance:      balance,
		Transactions: transactions,
	}, nil
}

func (s *Store) ClaimDaily(ctx context.Context, userID, day string) (int64, bool, error) {
	transaction := wallet.Transaction{
		ID:        "daily:" + day,
		Amount:    20,
		Reason:    "daily_reward",
		CreatedAt: time.Now().UTC(),
	}
	raw, err := json.Marshal(transaction)
	if err != nil {
		return 0, false, err
	}
	result, err := claimDailyScript.Run(ctx, s.client, []string{
		"wallet:" + userID,
		"daily:" + userID,
		"ledger:" + userID,
		"leaderboard",
	}, day, string(raw)).Slice()
	if err != nil {
		return 0, false, err
	}
	if len(result) != 2 {
		return 0, false, fmt.Errorf("unexpected daily claim response")
	}
	claimed, ok := result[0].(int64)
	if !ok {
		return 0, false, fmt.Errorf("unexpected daily claim status")
	}
	balance, ok := result[1].(int64)
	if !ok {
		return 0, false, fmt.Errorf("unexpected daily claim balance")
	}
	return balance, claimed == 1, nil
}

func (s *Store) AwardMatchWin(ctx context.Context, userID, matchID string) (int64, bool, error) {
	transaction := wallet.Transaction{
		ID:        "match:" + matchID,
		Amount:    50,
		Reason:    "match_win",
		CreatedAt: time.Now().UTC(),
	}
	raw, err := json.Marshal(transaction)
	if err != nil {
		return 0, false, err
	}
	result, err := awardMatchScript.Run(ctx, s.client, []string{
		"wallet:" + userID,
		"match-award:" + matchID + ":" + userID,
		"ledger:" + userID,
		"leaderboard",
	}, string(raw)).Slice()
	if err != nil {
		return 0, false, err
	}
	if len(result) != 2 {
		return 0, false, fmt.Errorf("unexpected match reward response")
	}
	awarded, ok := result[0].(int64)
	if !ok {
		return 0, false, fmt.Errorf("unexpected match reward status")
	}
	balance, ok := result[1].(int64)
	if !ok {
		return 0, false, fmt.Errorf("unexpected match reward balance")
	}
	return balance, awarded == 1, nil
}

func (s *Store) Leaderboard(ctx context.Context, limit int64) ([]wallet.LeaderboardEntry, error) {
	if limit < 1 || limit > 100 {
		limit = 20
	}
	scores, err := s.client.ZRevRangeWithScores(ctx, "leaderboard", 0, limit-1).Result()
	if err != nil {
		return nil, err
	}
	entries := make([]wallet.LeaderboardEntry, 0, len(scores))
	for _, score := range scores {
		userID, ok := score.Member.(string)
		if !ok {
			continue
		}
		name, err := s.client.HGet(ctx, "wallet:"+userID, "name").Result()
		if err != nil {
			return nil, err
		}
		entries = append(entries, wallet.LeaderboardEntry{
			UserID: userID,
			Name:   name,
			Coins:  int64(score.Score),
		})
	}
	return entries, nil
}

var claimDailyScript = redis.NewScript(`
if redis.call("GET", KEYS[2]) == ARGV[1] then
  return {0, tonumber(redis.call("HGET", KEYS[1], "coins") or "0")}
end
redis.call("SET", KEYS[2], ARGV[1])
local balance = redis.call("HINCRBY", KEYS[1], "coins", 20)
redis.call("ZINCRBY", KEYS[4], 20, string.sub(KEYS[1], 8))
redis.call("LPUSH", KEYS[3], ARGV[2])
redis.call("LTRIM", KEYS[3], 0, 49)
return {1, balance}
`)

var awardMatchScript = redis.NewScript(`
if redis.call("SET", KEYS[2], "1", "NX") == false then
  return {0, tonumber(redis.call("HGET", KEYS[1], "coins") or "0")}
end
local balance = redis.call("HINCRBY", KEYS[1], "coins", 50)
redis.call("ZINCRBY", KEYS[4], 50, string.sub(KEYS[1], 8))
redis.call("LPUSH", KEYS[3], ARGV[1])
redis.call("LTRIM", KEYS[3], 0, 49)
return {1, balance}
`)

func (s *Store) Close() error { return s.client.Close() }
