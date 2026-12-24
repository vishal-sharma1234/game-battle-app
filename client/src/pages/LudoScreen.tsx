import type { LudoGameState } from "../hooks/useBattleSocket";

interface Props {
  state: LudoGameState;
  playerId: string;
  opponentDisconnected: boolean;
  onRoll: () => void;
  onMove: (token: number) => void;
  onLeave: () => void;
}

function tokenPosition(progress: number, start: number, owner: number, token: number) {
  if (progress < 0) {
    const bases = owner === 0
      ? [[15, 15], [25, 15], [15, 25], [25, 25]]
      : [[75, 75], [85, 75], [75, 85], [85, 85]];
    return { left: `${bases[token][0]}%`, top: `${bases[token][1]}%` };
  }
  if (progress >= 52) {
    const angle = (start / 52) * Math.PI * 2 - Math.PI / 2;
    const radius = 30 - (progress - 52) * 4.5;
    return {
      left: `${50 + Math.cos(angle) * radius}%`,
      top: `${50 + Math.sin(angle) * radius}%`,
    };
  }
  const index = (start + progress) % 52;
  const angle = (index / 52) * Math.PI * 2 - Math.PI / 2;
  return {
    left: `${50 + Math.cos(angle) * 39}%`,
    top: `${50 + Math.sin(angle) * 39}%`,
  };
}

export default function LudoScreen({ state, playerId, opponentDisconnected, onRoll, onMove, onLeave }: Props) {
  const players = Object.values(state.players).sort((a, b) => a.start_position - b.start_position);
  const me = state.players[playerId];
  const opponent = players.find((player) => player.id !== playerId);
  const myTurn = state.turn_id === playerId;
  const canMove = myTurn && state.has_rolled;

  if (!me || !opponent) return null;

  return (
    <main className="ludo-shell">
      <header className="ludo-header">
        <div>
          <p className="eyebrow">BATTLEARENA · 1V1</p>
          <h1>Ludo</h1>
        </div>
        <button className="ludo-exit" onClick={onLeave}>Leave</button>
      </header>

      <div className="ludo-players">
        <div className={`ludo-player ${myTurn ? "active" : ""}`}>
          <span className="ludo-player-dot green" />
          <span>{me.name} <small>YOU</small></span>
          <b>{me.tokens.filter((token) => token.progress === 57).length}/4</b>
        </div>
        <div className={`ludo-player ${!myTurn ? "active" : ""}`}>
          <span className="ludo-player-dot red" />
          <span>{opponent.name}</span>
          <b>{opponent.tokens.filter((token) => token.progress === 57).length}/4</b>
        </div>
      </div>

      {opponentDisconnected && <p className="ludo-notice">Your opponent disconnected.</p>}

      <section className="ludo-board" aria-label="Ludo board">
        <div className="ludo-board-center">
          <span>BA</span>
          <small>FINISH</small>
        </div>
        {players.map((player, owner) => player.tokens.map((token, index) => {
          const isMine = player.id === playerId;
          const position = tokenPosition(token.progress, player.start_position, owner, index);
          return (
            <button
              key={`${player.id}-${index}`}
              className={`ludo-token ${owner === 0 ? "green" : "red"} ${isMine && canMove ? "selectable" : ""} ${token.progress === 57 ? "at-home" : ""}`}
              style={position}
              disabled={!isMine || !canMove || token.progress === 57}
              aria-label={`${player.name} token ${index + 1}, progress ${token.progress}`}
              onClick={() => onMove(index)}
            >
              {index + 1}
            </button>
          );
        }))}
      </section>

      <section className="ludo-controls">
        <div className="ludo-turn-copy">
          <small>{myTurn ? (state.has_rolled ? "CHOOSE A TOKEN" : "YOUR TURN") : "OPPONENT'S TURN"}</small>
          <strong>{state.has_rolled ? `Dice: ${state.dice}` : myTurn ? "Roll to play" : "Waiting…"}</strong>
        </div>
        {state.has_rolled ? (
          <div className="ludo-token-actions">
            {me.tokens.map((token, index) => (
              <button
                key={index}
                disabled={!canMove || token.progress === 57}
                onClick={() => onMove(index)}
                aria-label={`Move token ${index + 1}`}
              >
                {index + 1}
              </button>
            ))}
          </div>
        ) : (
          <button className="ludo-roll-button" disabled={!myTurn} onClick={onRoll}>
            Roll dice <span>🎲</span>
          </button>
        )}
      </section>
      <p className="ludo-rule-note">A six brings a token out. Reach home with an exact roll. No cash stakes.</p>
    </main>
  );
}
