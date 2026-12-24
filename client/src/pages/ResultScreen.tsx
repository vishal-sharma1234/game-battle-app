import ResultModal from "../components/ResultModal";

interface Props {
  result: "victory" | "defeat";
  onPlayAgain: () => void;
  coinsAwarded?: number;
}

export default function ResultScreen({ result, onPlayAgain, coinsAwarded = 0 }: Props) {
  return (
    <main className="min-h-dvh bg-zinc-950">
      <ResultModal result={result} onPlayAgain={onPlayAgain} coinsAwarded={coinsAwarded} />
    </main>
  );
}
