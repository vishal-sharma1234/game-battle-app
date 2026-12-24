interface Props {
  result: "victory" | "defeat";
  onPlayAgain: () => void;
  coinsAwarded?: number;
}

export default function ResultModal({ result, onPlayAgain, coinsAwarded = 0 }: Props) {
  const victory = result === "victory";
  return (
    <div className="fixed inset-0 z-20 grid place-items-center bg-black/80 p-5 backdrop-blur-sm">
      <section className="w-full max-w-sm rounded-3xl border border-white/10 bg-zinc-900 p-8 text-center shadow-2xl">
        <p className="mb-2 text-xs font-black uppercase tracking-[0.3em] text-zinc-400">
          Match complete
        </p>
        <h1
          className={`text-5xl font-black ${victory ? "text-emerald-400" : "text-red-400"}`}
        >
          {victory ? "Victory" : "Defeat"}
        </h1>
        {coinsAwarded > 0 && (
          <p className="mt-4 text-sm font-bold text-amber-300">
            +{coinsAwarded} virtual coins earned
          </p>
        )}
        <button
          onClick={onPlayAgain}
          className="mt-8 min-h-14 w-full rounded-2xl bg-indigo-500 font-black shadow-lg shadow-indigo-950/50 active:bg-indigo-600"
        >
          Play Again
        </button>
      </section>
    </div>
  );
}
