interface Props {
  entries: string[];
}

export default function BattleLog({ entries }: Props) {
  return (
    <section className="h-36 overflow-y-auto rounded-2xl border border-white/10 bg-black/30 p-4 text-sm">
      <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-zinc-500">
        Battle log
      </p>
      <div className="space-y-1.5">
        {entries.map((entry, index) => (
          <p key={`${entry}-${index}`} className="text-zinc-300">
            {entry}
          </p>
        ))}
      </div>
    </section>
  );
}
