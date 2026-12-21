import type { PlayerState } from "../hooks/useBattleSocket";

interface Props {
  player: PlayerState;
  active: boolean;
  label: string;
}

export default function PlayerCard({ player, active, label }: Props) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 shadow-xl backdrop-blur">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-zinc-400">
            {label}
          </p>
          <h2 className="truncate text-lg font-black">{player.name}</h2>
        </div>
        {active && (
          <span className="rounded-full bg-emerald-400 px-2 py-1 text-[10px] font-black text-emerald-950">
            YOUR TURN
          </span>
        )}
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-zinc-950">
        <div
          className={`h-full transition-all duration-500 ${player.hp > 35 ? "bg-emerald-400" : player.hp > 15 ? "bg-amber-400" : "bg-red-500"}`}
          style={{ width: `${player.hp}%` }}
        />
      </div>
      <div className="mt-2 flex justify-between text-sm">
        <span>{player.hp} HP</span>
        {player.defending && <span className="text-sky-300">Defending</span>}
      </div>
    </section>
  );
}
