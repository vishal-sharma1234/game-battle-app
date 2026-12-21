package models

import "context"

// MatchRepository is intentionally narrow so PostgreSQL/MySQL implementations
// can be added later without coupling the websocket or game loop to SQL.
type MatchRepository interface {
	SaveMatch(ctx context.Context, match GameState) error
	SavePlayer(ctx context.Context, player PlayerState) error
}

// SQLRepositoryStub documents the future SQL implementation boundary.
type SQLRepositoryStub struct{}

func (SQLRepositoryStub) SaveMatch(context.Context, GameState) error {
	return nil
}

func (SQLRepositoryStub) SavePlayer(context.Context, PlayerState) error {
	return nil
}
