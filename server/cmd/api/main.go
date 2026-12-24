package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gorilla/websocket"
	"go.uber.org/zap"

	"game-battle-app/server/internal/hub"
	redisstore "game-battle-app/server/internal/redis"
	"game-battle-app/server/internal/session"
	"game-battle-app/server/internal/wallet"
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

	sessionSecret := []byte(os.Getenv("SESSION_SECRET"))
	if len(sessionSecret) < 32 {
		if env("APP_ENV", "development") == "production" {
			logger.Fatal("SESSION_SECRET must contain at least 32 bytes in production")
		}
		sessionSecret = make([]byte, 32)
		if _, err := rand.Read(sessionSecret); err != nil {
			logger.Fatal("could not initialize development session secret", zap.Error(err))
		}
		logger.Warn("using a temporary development session secret; sessions expire when the server restarts")
	}
	sessions, err := session.New(sessionSecret)
	if err != nil {
		logger.Fatal("could not initialize session signing", zap.Error(err))
	}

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

	battleHub := hub.New(store, logger, sessions)
	go battleHub.Run()

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("/api/guest-session", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}
		var payload struct {
			Name string `json:"name"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&payload); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid request"})
			return
		}
		name := strings.TrimSpace(payload.Name)
		runes := []rune(name)
		if name == "" {
			name = "Runner"
		} else if len(runes) > 24 {
			name = string(runes[:24])
		}
		userID, token, err := sessions.Issue()
		if err != nil {
			logger.Error("could not create guest session", zap.Error(err))
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not create guest session"})
			return
		}
		walletEnabled := false
		if walletStore, ok := store.(wallet.Store); ok {
			if err := walletStore.RegisterUser(r.Context(), userID, name); err != nil {
				logger.Error("could not create guest wallet", zap.Error(err))
				writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "wallet storage unavailable"})
				return
			}
			walletEnabled = true
		}
		writeJSON(w, http.StatusCreated, map[string]any{
			"user_id":        userID,
			"token":          token,
			"name":           name,
			"wallet_enabled": walletEnabled,
		})
	})
	mux.HandleFunc("/api/wallet", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}
		userID, ok := authenticatedUser(w, r, sessions)
		if !ok {
			return
		}
		walletStore, ok := store.(wallet.Store)
		if !ok {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "wallet storage requires Redis"})
			return
		}
		summary, err := walletStore.GetWallet(r.Context(), userID)
		if err != nil {
			logger.Error("could not read wallet", zap.Error(err))
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not read wallet"})
			return
		}
		writeJSON(w, http.StatusOK, summary)
	})
	mux.HandleFunc("/api/rewards/daily", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}
		userID, ok := authenticatedUser(w, r, sessions)
		if !ok {
			return
		}
		walletStore, ok := store.(wallet.Store)
		if !ok {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "wallet storage requires Redis"})
			return
		}
		balance, claimed, err := walletStore.ClaimDaily(r.Context(), userID, time.Now().UTC().Format("2006-01-02"))
		if err != nil {
			logger.Error("could not claim daily reward", zap.Error(err))
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not claim daily reward"})
			return
		}
		if !claimed {
			writeJSON(w, http.StatusConflict, map[string]any{"error": "daily reward already claimed", "balance": balance})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"claimed": true, "coins_awarded": 20, "balance": balance})
	})
	mux.HandleFunc("/api/leaderboard", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}
		walletStore, ok := store.(wallet.Store)
		if !ok {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "leaderboard storage requires Redis"})
			return
		}
		limit, _ := strconv.ParseInt(r.URL.Query().Get("limit"), 10, 64)
		entries, err := walletStore.Leaderboard(r.Context(), limit)
		if err != nil {
			logger.Error("could not read leaderboard", zap.Error(err))
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not read leaderboard"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"entries": entries})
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
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func authenticatedUser(w http.ResponseWriter, r *http.Request, sessions *session.Manager) (string, bool) {
	authHeader := r.Header.Get("Authorization")
	token, found := strings.CutPrefix(authHeader, "Bearer ")
	if !found || strings.TrimSpace(token) == "" {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authorization required"})
		return "", false
	}
	userID, err := sessions.Verify(strings.TrimSpace(token))
	if err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid or expired session"})
		return "", false
	}
	return userID, true
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
