import ActionBar from "../components/ActionBar";
import BattleLog from "../components/BattleLog";
import PlayerCard from "../components/PlayerCard";
import type {
  BattleAction,
  GameState,
  MatchPayload,
} from "../hooks/useBattleSocket";

interface Props {
  match: MatchPayload;
  state: GameState;
  onAction: (action: BattleAction) => void;
  opponentDisconnected: boolean;
}

export default function BattleScreen({
  match,
  state,
  onAction,
  opponentDisconnected,
}: Props) {
  const me = state.players[match.player_id];
  const opponent = state.players[match.opponent_id];
  const isMyTurn = state.current_turn === match.player_id;

  if (!me || !opponent) return null;

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))]">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">
            Live match
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Room {match.room_id.slice(-8)}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-2 text-xs font-black ${isMyTurn ? "bg-emerald-400 text-emerald-950" : "bg-zinc-800 text-zinc-300"}`}
        >
          {isMyTurn ? "YOUR TURN" : "ENEMY TURN"}
        </span>
      </header>

      {opponentDisconnected && (
        <div className="mb-3 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-300">
          Your opponent disconnected.
        </div>
      )}

      <div className="grid gap-3">
        <PlayerCard player={me} active={isMyTurn} label="You" />
        <PlayerCard player={opponent} active={!isMyTurn} label="Opponent" />
        <BattleLog entries={state.battle_log} />
        <ActionBar
          active={isMyTurn && state.status === "playing"}
          onAction={onAction}
        />
      </div>
    </main>
  );
}
