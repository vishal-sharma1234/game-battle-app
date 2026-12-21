interface Props { onBattle: () => void; onRunner: () => void }
export default function GameMenu({ onBattle, onRunner }: Props) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-3xl place-items-center px-5 py-12">
      <section className="w-full">
        <div className="text-center">
          <div className="text-5xl">⚔️</div>
          <p className="mt-4 text-xs font-black uppercase tracking-[0.35em] text-indigo-300">Battle Arena</p>
          <h1 className="mt-2 text-4xl font-black">Choose your game</h1>
          <p className="mt-3 text-sm text-zinc-400">Pick a challenge and enter the arena.</p>
        </div>
        <div className="mt-9 grid gap-4 sm:grid-cols-2">
          <button onClick={onBattle} className="rounded-3xl border border-indigo-400/20 bg-indigo-500/10 p-6 text-left transition hover:bg-indigo-500/20">
            <div className="text-5xl">🥊</div><h2 className="mt-5 text-2xl font-black">Battle Duel</h2>
            <p className="mt-2 text-sm text-zinc-400">Challenge another fighter in a real-time 1v1 battle.</p>
            <span className="mt-6 inline-block rounded-xl bg-indigo-500 px-4 py-3 text-sm font-black">Play Battle →</span>
          </button>
          <button onClick={onRunner} className="rounded-3xl border border-lime-400/20 bg-lime-500/10 p-6 text-left transition hover:bg-lime-500/20">
            <div className="text-5xl">🏃‍♂️</div><h2 className="mt-5 text-2xl font-black">Boy Runner</h2>
            <p className="mt-2 text-sm text-zinc-400">Race a live opponent. Jump hurdles and slide under barriers.</p>
            <span className="mt-6 inline-block rounded-xl bg-lime-400 px-4 py-3 text-sm font-black text-zinc-950">Start racing →</span>
          </button>
        </div>
      </section>
    </main>
  );
}
