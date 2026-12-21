import LobbyScreen from "./pages/LobbyScreen";
import BattleScreen from "./pages/BattleScreen";
import ResultScreen from "./pages/ResultScreen";
import { useBattleSocket } from "./hooks/useBattleSocket";

export default function App() {
  const battle = useBattleSocket();

  const playAgain = () => {
    battle.findMatch("Fighter");
  };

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
    <LobbyScreen
      searching={battle.searching}
      connected={battle.connected}
      error={battle.error}
      onFindMatch={battle.findMatch}
      onLeave={battle.leaveQueue}
    />
  );
}
