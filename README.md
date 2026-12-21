# BattleArena

A real-time 1v1 battle monorepo with a React/Vite/Tailwind client, Go WebSocket server, Redis matchmaking state, and Capacitor Android wrapper.

## Prerequisites

- Go 1.22+
- Node.js 20+
- Docker Desktop or Docker Engine (optional)
- Android Studio (for Android builds)

## Start locally without Docker

Redis is optional for local development. If Redis is unavailable, the server continues with in-process match state.

```powershell
# Terminal 1: start the Go server
cd server
go mod tidy
go run ./cmd/api

# Terminal 2: start Vite
cd client
npm install
npm run dev
```

Open `http://localhost:5173` and use two browser tabs to test matchmaking.

## Start Redis with Docker

```bash
docker compose up -d redis
```

The Go server automatically connects to `localhost:6379`.

## Android

```bash
cd client
npm install
npx cap add android
npm run android:sync
npm run android:open
```

For a physical Android device, update the WebSocket URL in `src/hooks/useBattleSocket.ts` to the LAN address of the Go server.

## WebSocket protocol

Client messages: `JOIN_QUEUE`, `LEAVE_QUEUE`, `PLAYER_ACTION`.

Server messages: `MATCH_FOUND`, `STATE_UPDATE`, `MATCH_END`, `OPPONENT_DISCONNECTED`, `ERROR`.

## Health check

`GET http://localhost:8080/health`
