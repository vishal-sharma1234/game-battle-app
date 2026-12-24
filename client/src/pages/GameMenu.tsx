import { useEffect, useState } from "react";
import { apiBaseUrl, ensureGuestSession, type GameMode, type LeaderboardEntry } from "../hooks/useBattleSocket";

interface WalletData {
  balance: number;
}

interface Props {
  connected: boolean;
  searching: boolean;
  error: string | null;
  onFindMatch: (name: string, mode: GameMode) => void;
  onLeave: () => void;
  onSoloRun: () => void;
}

export default function GameMenu({
  connected,
  searching,
  error,
  onFindMatch,
  onLeave,
  onSoloRun,
}: Props) {
  const [name, setName] = useState(localStorage.getItem("battle-arena-name") || "");
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [walletEnabled, setWalletEnabled] = useState(false);
  const [dailyClaimed, setDailyClaimed] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [walletMessage, setWalletMessage] = useState("");

  useEffect(() => {
    let active = true;
    const loadWallet = async () => {
      try {
        const session = await ensureGuestSession(name.trim() || "Runner");
        if (!active) return;
        setWalletEnabled(session.wallet_enabled);
        if (!session.wallet_enabled) return;
        const response = await fetch(`${apiBaseUrl()}/api/wallet`, {
          headers: { Authorization: `Bearer ${session.token}` },
        });
        if (!response.ok) throw new Error("Wallet service unavailable");
        const data = await response.json() as WalletData;
        if (active) setWallet(data);
        const boardResponse = await fetch(`${apiBaseUrl()}/api/leaderboard?limit=3`);
        if (boardResponse.ok) {
          const board = await boardResponse.json() as { entries: LeaderboardEntry[] };
          if (active) setLeaderboard(board.entries);
        }
      } catch {
        if (active) setWalletMessage("Connect Redis to enable the virtual wallet and leaderboard.");
      }
    };
    void loadWallet();
    return () => { active = false; };
  }, []);

  const claimDailyReward = async () => {
    const token = localStorage.getItem("battle-arena-session-token");
    if (!token) return;
    setWalletMessage("");
    try {
      const response = await fetch(`${apiBaseUrl()}/api/rewards/daily`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json() as { balance?: number; error?: string };
      if (response.status === 409) {
        setDailyClaimed(true);
        setWalletMessage("You already claimed today’s reward.");
        return;
      }
      if (!response.ok) throw new Error(result.error || "Could not claim the daily reward");
      setWallet((old) => ({ balance: result.balance ?? (old?.balance || 0) }));
      setDailyClaimed(true);
      setWalletMessage("20 coins added to your wallet.");
    } catch (claimError) {
      setWalletMessage(claimError instanceof Error ? claimError.message : "Could not claim the daily reward");
    }
  };

  const start = (mode: GameMode) => {
    const playerName = name.trim().slice(0, 24) || "Runner";
    localStorage.setItem("battle-arena-name", playerName);
    onFindMatch(playerName, mode);
  };

  return (
    <main className="game-menu">
      <section className="game-menu-card">
        <span className="game-menu-emblem">B</span>
        <p className="game-menu-kicker">FREE TO PLAY · PLAY TOGETHER</p>
        <h1>BattleArena</h1>
        <p className="game-menu-copy">Race friends, roll the dice, and earn coins for play.</p>

        <label className="game-name-label" htmlFor="game-name">PLAYER NAME</label>
        <input
          id="game-name"
          value={name}
          maxLength={24}
          onChange={(event) => setName(event.target.value)}
          placeholder="Your name"
        />

        <section className="wallet-panel">
          <div className="wallet-summary">
            <span className="wallet-coin-icon">◉</span>
            <div>
              <small>YOUR COINS</small>
              <strong>{wallet?.balance ?? "—"}</strong>
            </div>
          </div>
          <div className="wallet-actions">
            <button disabled={!walletEnabled || dailyClaimed} onClick={claimDailyReward}>
              {dailyClaimed ? "Daily claimed" : "Claim +20 daily"}
            </button>
            <span>Win a match · +50 coins</span>
          </div>
          {walletMessage && <p className="wallet-message">{walletMessage}</p>}
          {leaderboard.length > 0 && (
            <div className="mini-leaderboard">
              <small>TOP PLAYERS</small>
              {leaderboard.map((entry, index) => (
                <span key={entry.user_id}>{index + 1}. {entry.name} <b>{entry.coins}</b></span>
              ))}
            </div>
          )}
        </section>

        <div className="game-mode-grid">
          <button className="mode-card runner-mode" disabled={searching} onClick={() => start("runner")}>
            <span className="mode-icon">🏃</span>
            <strong>Runner Battle</strong>
            <small>Race another player to the finish</small>
            <span className="mode-action">FIND RACE →</span>
          </button>
          <button className="mode-card ludo-mode" disabled={searching} onClick={() => start("ludo")}>
            <span className="mode-icon">🎲</span>
            <strong>Ludo</strong>
            <small>Take turns and race your tokens home</small>
            <span className="mode-action">FIND GAME →</span>
          </button>
        </div>

        <button className="solo-run-button" disabled={searching} onClick={onSoloRun}>
          Or play a solo runner
        </button>
        {searching && (
          <button className="queue-cancel" onClick={onLeave}>
            <span className="search-spinner" /> Searching for an opponent · Cancel
          </button>
        )}
        <p className="connection-status">
          <span className={connected ? "connection-dot online" : "connection-dot"} />
          {connected ? "Multiplayer server connected" : "Connects when you start a match"}
        </p>
        {error && <p className="game-menu-error">{error}</p>}
        <p className="virtual-coin-note">Coins are virtual, non-transferable, and have no cash value.</p>
      </section>
    </main>
  );
}
