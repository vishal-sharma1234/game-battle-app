import { useEffect, useState } from "react";
import { useRunnerSocket } from "../hooks/useRunnerSocket";

interface Props { onBack: () => void }

export default function RunnerScreen({ onBack }: Props) {
  const race = useRunnerSocket();
  const [name, setName] = useState("");
  const [held, setHeld] = useState<"jump" | "slide" | null>(null);
  const me = race.match && race.state?.players[race.match.player_id];
  const opponent = race.match && race.state?.players[race.match.opponent_id];
  const result = race.state?.status === "ended" && race.state.winner_id
    ? race.state.winner_id === race.match?.player_id ? "You won!" : "Opponent wins!"
    : null;

  const press = (action: "jump" | "slide") => {
    setHeld(action);
    race.sendInput(action);
  };
  const release = () => {
    setHeld(null);
    race.sendInput("run");
  };

  useEffect(() => {
    if (!race.match || race.state?.status !== "racing") return;
    const down = (event: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", " ", "w", "s"].includes(event.key)) event.preventDefault();
      if (event.repeat) return;
      if (event.key === "ArrowUp" || event.key === " " || event.key.toLowerCase() === "w") press("jump");
      if (event.key === "ArrowDown" || event.key.toLowerCase() === "s") press("slide");
    };
    const up = (event: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", " ", "w", "s"].includes(event.key)) release();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [race.match, race.state?.status, race.sendInput]);

  const progress = (value: number) => Math.min(100, value / 10);
  const lane = (player: { name: string; progress: number; action: string; finished: boolean }, mine: boolean) => (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 p-3">
      <div className="mb-2 flex justify-between text-xs font-bold">
        <span>{mine ? "YOU" : player.name}</span><span>{player.progress} / 1000 m</span>
      </div>
      <div className="relative h-20 overflow-hidden rounded-xl bg-gradient-to-b from-emerald-900 to-emerald-950">
        <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-white/20" />
        <div className="absolute right-2 top-2 bottom-2 w-1 rounded bg-white/80" />
        <div className="absolute top-1/2 -translate-y-1/2 text-3xl transition-all duration-100" style={{ left: `calc(${progress(player.progress)}% - 1rem)` }}>
          {player.action === "jump" ? "🤸" : player.action === "slide" ? "🛝" : "🏃"}
        </div>
        <div className="absolute bottom-1 left-2 text-[9px] font-black tracking-widest text-white/50">START</div>
        <div className="absolute bottom-1 right-2 text-[9px] font-black tracking-widest text-white/70">FINISH</div>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-lime-400 transition-all duration-100" style={{ width: `${progress(player.progress)}%` }} />
      </div>
      {player.finished && <p className="mt-1 text-xs font-bold text-lime-300">Finished!</p>}
    </div>
  );

  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-4 py-8">
      <header className="mb-8 flex items-center justify-between">
        <button onClick={onBack} className="rounded-xl border border-white/10 px-4 py-2 text-sm">← Games</button>
        <span className="text-xs font-black uppercase tracking-[0.25em] text-lime-300">BattleArena • Runner</span>
      </header>

      {!race.match ? (
        <section className="mx-auto max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-6 text-center">
          <div className="mb-4 text-6xl">🏃‍♂️</div>
          <p className="text-xs font-black uppercase tracking-[0.3em] text-lime-300">Multiplayer race</p>
          <h1 className="mt-2 text-3xl font-black">Ready, set, run!</h1>
          <p className="mt-3 text-sm text-zinc-400">Race another player. Jump over hurdles and slide under barriers.</p>
          <input value={name} onChange={e => setName(e.target.value)} maxLength={24} placeholder="Your runner name" className="mt-6 h-12 w-full rounded-xl border border-white/10 bg-black/30 px-4 outline-none focus:border-lime-400" />
          {race.searching ? (
            <button onClick={race.leaveQueue} className="mt-3 min-h-12 w-full rounded-xl border border-lime-400/30 bg-lime-400/10 font-bold">Searching… Cancel</button>
          ) : (
            <button onClick={() => race.findRace(name.trim() || "Runner")} className="mt-3 min-h-12 w-full rounded-xl bg-lime-400 font-black text-zinc-950">Find a race</button>
          )}
          <p className="mt-4 text-xs text-zinc-500">{race.connected ? "Server connected" : "Connects when you search"}</p>
          {race.error && <p className="mt-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{race.error}</p>}
        </section>
      ) : (
        <section>
          <div className="mb-5 text-center">
            <p className="text-xs font-black uppercase tracking-[0.3em] text-lime-300">Room {race.match.room_id.slice(-8)}</p>
            <h1 className="mt-2 text-3xl font-black">{result || (race.state?.status === "countdown" ? "Get ready…" : "Keep running!")}</h1>
            {race.state?.status === "countdown" && <p className="mt-2 text-sm text-zinc-400">Race starts in 3 seconds</p>}
            {race.opponentDisconnected && <p className="mt-2 text-sm text-amber-300">Your opponent disconnected.</p>}
          </div>
          <div className="grid gap-3">
            {me && lane(me, true)}
            {opponent && lane(opponent, false)}
          </div>
          {race.state?.status === "racing" && (
            <>
              <div className="mt-5 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-center text-sm font-bold text-amber-200">
                {((me?.progress ?? 0) < 200) ? "Next obstacle: JUMP at 200m" :
                 ((me?.progress ?? 0) < 400) ? "Next obstacle: SLIDE at 400m" :
                 ((me?.progress ?? 0) < 600) ? "Next obstacle: JUMP at 600m" :
                 ((me?.progress ?? 0) < 800) ? "Next obstacle: SLIDE at 800m" : "Final sprint! Reach the finish!"}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
              <button onPointerDown={e => { e.preventDefault(); press("jump"); }} onPointerUp={release} onPointerCancel={release} onPointerLeave={release} className={`min-h-20 touch-none rounded-2xl border text-xl font-black ${held === "jump" ? "border-cyan-300 bg-cyan-400/30" : "border-cyan-400/30 bg-cyan-500/15"}`}>⬆ JUMP</button>
              <button onPointerDown={e => { e.preventDefault(); press("slide"); }} onPointerUp={release} onPointerCancel={release} onPointerLeave={release} className={`min-h-20 touch-none rounded-2xl border text-xl font-black ${held === "slide" ? "border-amber-300 bg-amber-400/30" : "border-amber-400/30 bg-amber-500/15"}`}>⬇ SLIDE</button>
              </div>
            </>
          )}
          <p className="mt-4 text-center text-xs text-zinc-500">Keyboard: Space / ↑ to jump • ↓ to slide • Touch: hold the buttons</p>
          {result && <button onClick={() => { race.reset(); }} className="mt-5 min-h-12 w-full rounded-xl bg-lime-400 font-black text-zinc-950">Race again</button>}
        </section>
      )}
    </main>
  );
}
