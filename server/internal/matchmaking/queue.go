package matchmaking

import "sync"

type QueuePlayer struct {
	ID   string
	Name string
}

type Queue struct {
	mu      sync.Mutex
	players []QueuePlayer
}

func NewQueue() *Queue {
	return &Queue{}
}

func (q *Queue) Join(player QueuePlayer) (QueuePlayer, bool) {
	q.mu.Lock()
	defer q.mu.Unlock()

	for _, queued := range q.players {
		if queued.ID == player.ID {
			return QueuePlayer{}, false
		}
	}
	if len(q.players) == 0 {
		q.players = append(q.players, player)
		return QueuePlayer{}, false
	}
	opponent := q.players[0]
	q.players = q.players[1:]
	return opponent, true
}

func (q *Queue) Leave(playerID string) {
	q.mu.Lock()
	defer q.mu.Unlock()
	for i, player := range q.players {
		if player.ID == playerID {
			q.players = append(q.players[:i], q.players[i+1:]...)
			return
		}
	}
}

func (q *Queue) Length() int {
	q.mu.Lock()
	defer q.mu.Unlock()
	return len(q.players)
}
