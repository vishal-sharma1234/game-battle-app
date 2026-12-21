package redisstore

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"game-battle-app/server/internal/models"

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

func (s *Store) Close() error { return s.client.Close() }
