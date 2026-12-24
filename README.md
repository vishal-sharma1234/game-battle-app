# BattleArena

BattleArena is a free-to-play multiplayer game with an original 3D endless runner, online Runner Battle races, online two-player Ludo, and the original combat mode. Guest accounts can earn non-transferable virtual coins through a daily reward and match wins. No deposits, wagers, cash withdrawals, or cash-value rewards are supported.

## Requirements

- Go 1.22+
- Node.js 20+
- Redis (required for virtual wallets, rewards, and leaderboards)
- Docker Engine/Desktop (optional, for local Redis)

## Run locally

Start Redis from the repository root:

```bash
docker compose up -d redis
```

In one terminal:

```bash
cd server
go run ./cmd/api
```

In another terminal:

```bash
cd client
npm install
npm install
npm run dev
```

Open `http://localhost:5173`. To test matchmaking, open two browser sessions; each guest player needs a distinct session. The client uses the current host with port `8080` by default. Override with `VITE_API_URL` and `VITE_WS_URL` in the client environment when deploying or using a physical device.

The server can start without Redis so you can access the health endpoint and play with in-memory matchmaking, but wallet/reward/leaderboard endpoints return `503` and match state is not persisted. Set `REDIS_ADDR` to override the default `localhost:6379`.

## Sessions and deployment

Guest sessions are signed bearer tokens. Development uses a temporary random signing key, so active sessions expire when the server restarts. Set `SESSION_SECRET` to a stable secret of at least 32 bytes to preserve sessions; production (`APP_ENV=production`) refuses to start without it. Also configure `SERVER_ADDR` (default `:8080`). Use HTTPS/WSS and restrict allowed web origins before exposing a deployment publicly.

## Games and protocol

The game menu provides solo Runner, online Runner Battle, and Ludo. Online play uses the `/ws` WebSocket endpoint. A guest session is created with `POST /api/guest-session`; pass the returned token as `access_token` in `JOIN_QUEUE`.

Client messages: `JOIN_QUEUE` (`game_mode`: `runner`, `ludo`, or `combat`), `LEAVE_QUEUE`, `PLAYER_ACTION`, `RUNNER_PROGRESS`, `LUDO_ROLL`, `LUDO_MOVE`.

Server messages: `MATCH_FOUND`, `STATE_UPDATE`, `RUNNER_STATE`, `LUDO_STATE`, `MATCH_END`, `OPPONENT_DISCONNECTED`, `ERROR`.

## Virtual rewards and leaderboard

- `GET /api/wallet` — authenticated balance and transaction summary.
- `POST /api/rewards/daily` — authenticated daily claim for 20 virtual coins; repeat claims are rejected.
- `GET /api/leaderboard?limit=10` — top coin balances.
- Runner Battle and Ludo winners receive 50 virtual coins per match, with duplicate awards prevented server-side.

Coins are only game points: they cannot be transferred, redeemed, withdrawn, or used to enter paid matches. Rewarded ads, purchases, cash-prize tournaments, and ad-based coin claims are not implemented. Add ad integration only with provider-compliant server-side verification; never award coins from an unverified client claim.

## Android

```bash
cd client
npx cap add android
npm run android:sync
npm run android:open
```

Set `VITE_API_URL` and `VITE_WS_URL` to the reachable server addresses before building for a physical device.

## Health check

`GET http://localhost:8080/health`
