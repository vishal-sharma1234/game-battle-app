import ResultModal from "../components/ResultModal";

interface Props {
  result: "victory" | "defeat";
  onPlayAgain: () => void;
}

export default function ResultScreen({ result, onPlayAgain }: Props) {
  return (
    <main className="min-h-dvh bg-zinc-950">
      <ResultModal result={result} onPlayAgain={onPlayAgain} />
    </main>
  );
}
