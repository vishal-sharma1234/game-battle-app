import { useState } from "react";
import BattleScreen from "./pages/BattleScreen";
import GameMenu from "./pages/GameMenu";
import LudoScreen from "./pages/LudoScreen";
import ResultScreen from "./pages/ResultScreen";
import ThreeRun from "./pages/ThreeRun";
import { useBattleSocket } from "./hooks/useBattleSocket";

export default function App() {
  const game = useBattleSocket();
  const [soloRun, setSoloRun] = useState(false);

  const playAgain = () => {
    const mode = game.match?.game_mode || "runner";
    game.findMatch(localStorage.getItem("battle-arena-name") || "Runner", mode);
  };

  if (soloRun) {
    return <ThreeRun onExit={() => setSoloRun(false)} />;
  }

  if (game.result) {
    return (
      <ResultScreen
        result={game.result}
        onPlayAgain={playAgain}
        coinsAwarded={game.matchReward?.coinsAwarded}
      />
    );
  }

  if (game.match?.game_mode === "runner" && game.runnerState) {
    return (
      <ThreeRun
        multiplayer={{
          state: game.runnerState,
          playerId: game.match.player_id,
          opponentDisconnected: game.opponentDisconnected,
          onProgress: game.sendRunnerProgress,
          onExit: game.leaveGame,
        }}
      />
    );
  }

  if (game.match?.game_mode === "ludo" && game.ludoState) {
    return (
      <LudoScreen
        state={game.ludoState}
        playerId={game.match.player_id}
        opponentDisconnected={game.opponentDisconnected}
        onRoll={game.sendLudoRoll}
        onMove={game.sendLudoMove}
        onLeave={game.leaveGame}
      />
    );
  }

  if (game.match && game.gameState) {
    return (
      <BattleScreen
        match={game.match}
        state={game.gameState}
        onAction={game.sendAction}
        opponentDisconnected={game.opponentDisconnected}
      />
    );
  }

  if (game.match) {
    return (
      <main className="game-menu">
        <section className="game-menu-card">
          <p className="game-menu-kicker">MATCH FOUND</p>
          <h1>Preparing your game…</h1>
          <p className="game-menu-copy">Connecting you with {game.match.opponent_name}.</p>
          <button className="solo-run-button" onClick={game.leaveGame}>Return to menu</button>
        </section>
      </main>
    );
  }

  return (
    <GameMenu
      connected={game.connected}
      searching={game.searching}
      error={game.error}
      onFindMatch={game.findMatch}
      onLeave={game.leaveQueue}
      onSoloRun={() => setSoloRun(true)}
    />
  );
}
