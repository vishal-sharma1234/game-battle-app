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

Open `http://localhost:5173`. Use two browser tabs (or two devices on the same network) to test multiplayer matchmaking. Choose **Boy Runner** from the game menu to test the runner race.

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

For a physical Android device, set `VITE_WS_URL=ws://YOUR_COMPUTER_LAN_IP:8080/ws` in the client environment before building. Both Battle and Runner use this setting.

## WebSocket protocol

Battle client messages: `JOIN_QUEUE`, `LEAVE_QUEUE`, `PLAYER_ACTION`.

Runner client messages: `JOIN_RUNNER_QUEUE`, `LEAVE_RUNNER_QUEUE`, `RUNNER_INPUT`.

Runner server messages: `RUNNER_MATCH_FOUND`, `RUNNER_STATE_UPDATE`. The race starts after a 3-second countdown. The server owns race progress and checks hurdles at 200m/600m (jump) and barriers at 400m/800m (slide). Missing an obstacle costs distance. Runner inputs are `run`, `jump`, and `slide`.

Keyboard controls: Space / Arrow Up to jump; Arrow Down to slide. On touch screens, hold the Jump or Slide buttons.

## Health check

`GET http://localhost:8080/health`
