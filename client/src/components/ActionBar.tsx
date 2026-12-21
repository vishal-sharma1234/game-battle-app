import type { BattleAction } from "../hooks/useBattleSocket";

interface Props {
  active: boolean;
  onAction: (action: BattleAction) => void;
}

export default function ActionBar({ active, onAction }: Props) {
  const actions: { label: string; action: BattleAction; style: string }[] = [
    {
      label: "Attack",
      action: "attack",
      style: "bg-red-500 active:bg-red-600",
    },
    {
      label: "Defend",
      action: "defend",
      style: "bg-sky-500 active:bg-sky-600",
    },
    {
      label: "Heal",
      action: "heal",
      style: "bg-emerald-500 active:bg-emerald-600",
    },
  ];
  return (
    <div className="grid grid-cols-3 gap-2">
      {actions.map((item) => (
        <button
          key={item.action}
          disabled={!active}
          onClick={() => onAction(item.action)}
          className={`min-h-16 rounded-2xl px-2 text-sm font-black shadow-lg transition disabled:cursor-not-allowed disabled:opacity-40 ${item.style}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
