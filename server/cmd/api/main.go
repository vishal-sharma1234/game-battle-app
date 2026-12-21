package main

import (
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"os"

	"github.com/gorilla/websocket"
	"go.uber.org/zap"

	"game-battle-app/server/internal/hub"
	redisstore "game-battle-app/server/internal/redis"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

func main() {
	logger, err := zap.NewProduction()
	if err != nil {
		panic(err)
	}
	defer logger.Sync()

	redisAddr := env("REDIS_ADDR", "localhost:6379")
	var store hub.Store
	redisStore, redisErr := redisstore.New(redisAddr)
	if redisErr != nil {
		logger.Warn("Redis unavailable; continuing with in-process match state", zap.String("address", redisAddr), zap.Error(redisErr))
	} else {
		store = redisStore
		defer redisStore.Close()
		logger.Info("Redis connected", zap.String("address", redisAddr))
	}

	battleHub := hub.New(store, logger)
	go battleHub.Run()

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})
	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			logger.Error("websocket upgrade failed", zap.Error(err))
			return
		}
		idBytes := make([]byte, 16)
		if _, err := rand.Read(idBytes); err != nil {
			_ = conn.Close()
			return
		}
		id := hex.EncodeToString(idBytes)
		battleHub.Register(&hub.Client{ID: id, Name: "Fighter", Conn: conn, Send: make(chan []byte, 64)})
	})

	addr := env("SERVER_ADDR", ":8080")
	logger.Info("BattleArena server listening", zap.String("address", addr))
	if err := http.ListenAndServe(addr, withCORS(mux)); err != nil {
		logger.Fatal("server stopped", zap.Error(err))
	}
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
