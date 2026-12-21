import { useState } from "react";

interface Props {
  searching: boolean;
  connected: boolean;
  error: string | null;
  onFindMatch: (name: string) => void;
  onLeave: () => void;
}

export default function LobbyScreen({
  searching,
  connected,
  error,
  onFindMatch,
  onLeave,
}: Props) {
  const [name, setName] = useState("");
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <section className="w-full max-w-md text-center">
        <div className="mx-auto mb-5 grid h-20 w-20 place-items-center rounded-3xl border border-indigo-400/30 bg-indigo-500/15 text-3xl shadow-2xl shadow-indigo-950">
          ⚔
        </div>
        <p className="text-xs font-black uppercase tracking-[0.35em] text-indigo-300">
          Battle Arena
        </p>
        <h1 className="mt-2 text-4xl font-black">Enter the arena</h1>
        <p className="mt-3 text-sm text-zinc-400">
          Challenge another fighter in a fast 1v1 duel.
        </p>

        <label
          className="mt-8 block text-left text-xs font-bold uppercase tracking-widest text-zinc-400"
          htmlFor="player-name"
        >
          Fighter name
        </label>
        <input
          id="player-name"
          value={name}
          maxLength={24}
          onChange={(event) => setName(event.target.value)}
          placeholder="Your name"
          className="mt-2 h-14 w-full rounded-2xl border border-white/10 bg-white/[0.07] px-4 outline-none transition placeholder:text-zinc-600 focus:border-indigo-400"
        />

        {searching ? (
          <button
            onClick={onLeave}
            className="mt-4 flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl border border-indigo-400/30 bg-indigo-500/15 font-black"
          >
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-300 border-t-transparent" />
            Searching… Tap to cancel
          </button>
        ) : (
          <button
            onClick={() => onFindMatch(name.trim() || "Fighter")}
            className="mt-4 min-h-14 w-full rounded-2xl bg-indigo-500 font-black shadow-xl shadow-indigo-950/60 active:scale-[0.98]"
          >
            Find Match
          </button>
        )}

        <p className="mt-4 text-xs text-zinc-500">
          <span
            className={`mr-2 inline-block h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-amber-400"}`}
          />
          {connected ? "Server connected" : "Connecting to server"}
        </p>
        {error && (
          <p className="mt-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
