import { useState } from "react";
import LobbyScreen from "./pages/LobbyScreen";
import BattleScreen from "./pages/BattleScreen";
import ResultScreen from "./pages/ResultScreen";
import GameMenu from "./pages/GameMenu";
import RunnerScreen from "./pages/RunnerScreen";
import { useBattleSocket } from "./hooks/useBattleSocket";

export default function App() {
  const battle = useBattleSocket();
  const [screen, setScreen] = useState<"menu" | "battle" | "runner">("menu");

  const playAgain = () => battle.findMatch("Fighter");

  if (screen === "runner") {
    return <RunnerScreen onBack={() => setScreen("menu")} />;
  }

  if (screen === "menu") {
    return <GameMenu onBattle={() => setScreen("battle")} onRunner={() => setScreen("runner")} />;
  }

  if (battle.result) {
    return <ResultScreen result={battle.result} onPlayAgain={playAgain} />;
  }
  if (battle.match && battle.gameState) {
    return (
      <BattleScreen
        match={battle.match}
        state={battle.gameState}
        onAction={battle.sendAction}
        opponentDisconnected={battle.opponentDisconnected}
      />
    );
  }
  return (
    <div>
      <button onClick={() => { if (battle.searching) battle.leaveQueue(); setScreen("menu"); }} className="fixed left-4 top-4 z-10 rounded-xl border border-white/10 bg-zinc-900 px-3 py-2 text-xs">← Games</button>
      <LobbyScreen
        searching={battle.searching}
        connected={battle.connected}
        error={battle.error}
        onFindMatch={battle.findMatch}
        onLeave={battle.leaveQueue}
      />
    </div>
  );
}
