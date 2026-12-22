import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

type Lane = -1 | 0 | 1;
type EntityType = "coin" | "barrier" | "log" | "branch";

interface Entity {
  lane: Lane;
  z: number;
  type: EntityType;
  collected?: boolean;
}

interface RunStats {
  score: number;
  coins: number;
  speed: number;
  best: number;
}

const STORAGE_KEY = "sunset-run-best";

export default function EndlessRun() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<number>(0);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const runningRef = useRef(false);
  const laneRef = useRef<Lane>(0);
  const jumpRef = useRef(0);
  const jumpVelocityRef = useRef(0);
  const slideRef = useRef(0);
  const entitiesRef = useRef<Entity[]>([]);
  const distanceRef = useRef(0);
  const coinsRef = useRef(0);
  const speedRef = useRef(0.42);
  const spawnRef = useRef(0.7);
  const lastTimeRef = useRef(0);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [stats, setStats] = useState<RunStats>(() => ({
    score: 0,
    coins: 0,
    speed: 1,
    best: Number(localStorage.getItem(STORAGE_KEY) || 0),
  }));

  const startRun = () => {
    laneRef.current = 0;
    jumpRef.current = 0;
    jumpVelocityRef.current = 0;
    slideRef.current = 0;
    entitiesRef.current = [];
    distanceRef.current = 0;
    coinsRef.current = 0;
    speedRef.current = 0.42;
    spawnRef.current = 0.75;
    lastTimeRef.current = performance.now();
    runningRef.current = true;
    setPaused(false);
    setRunning(true);
    setStats((old) => ({ ...old, score: 0, coins: 0, speed: 1 }));
  };

  const endRun = () => {
    runningRef.current = false;
    setRunning(false);
    const finalScore = Math.floor(distanceRef.current);
    setStats((old) => {
      const best = Math.max(old.best, finalScore);
      localStorage.setItem(STORAGE_KEY, String(best));
      return { ...old, score: finalScore, coins: coinsRef.current, speed: speedRef.current / 0.42, best };
    });
  };

  const moveLane = (direction: -1 | 1) => {
    laneRef.current = Math.max(-1, Math.min(1, laneRef.current + direction)) as Lane;
  };

  const jump = () => {
    if (jumpRef.current <= 1) {
      jumpVelocityRef.current = 420;
    }
  };

  const slide = () => {
    if (jumpRef.current < 20) slideRef.current = 0.72;
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!runningRef.current && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        startRun();
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "a") moveLane(-1);
      if (event.key === "ArrowRight" || event.key === "d") moveLane(1);
      if (event.key === "ArrowUp" || event.key === "w" || event.key === " ") jump();
      if (event.key === "ArrowDown" || event.key === "s") slide();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const laneX = (lane: Lane, z: number, width: number) => {
      const horizon = height * 0.38;
      const y = horizon + z * z * (height - horizon);
      const roadHalf = width * (0.12 + z * 0.29);
      return width * 0.5 + lane * roadHalf * 0.58;
    };
    let width = 0;
    let height = 0;

    const spawnEntity = () => {
      const lanes: Lane[] = [-1, 0, 1];
      const lane = lanes[Math.floor(Math.random() * lanes.length)];
      const roll = Math.random();
      let type: EntityType = "coin";
      if (roll > 0.72) type = "branch";
      else if (roll > 0.48) type = "log";
      else if (roll > 0.29) type = "barrier";
      entitiesRef.current.push({ lane, z: 0.02, type });

      if (type === "coin" && Math.random() > 0.45) {
        const secondLane = lanes[Math.floor(Math.random() * lanes.length)];
        entitiesRef.current.push({ lane: secondLane, z: -0.07, type: "coin" });
      }
    };

    const drawBackground = (w: number, h: number) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#8bd0da");
      sky.addColorStop(0.44, "#f7c782");
      sky.addColorStop(0.45, "#5d9d52");
      sky.addColorStop(1, "#173c2d");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = "rgba(255, 232, 166, .85)";
      ctx.beginPath();
      ctx.arc(w * 0.74, h * 0.16, Math.min(w, h) * 0.07, 0, Math.PI * 2);
      ctx.fill();

      const horizon = h * 0.38;
      ctx.fillStyle = "#315c3a";
      ctx.beginPath();
      ctx.moveTo(0, horizon);
      for (let x = 0; x <= w; x += 30) {
        ctx.lineTo(x, horizon - 18 - Math.sin(x * 0.025) * 12);
      }
      ctx.lineTo(w, h * 0.55);
      ctx.lineTo(0, h * 0.55);
      ctx.fill();

      ctx.fillStyle = "#4e3426";
      for (let i = 0; i < 14; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = ((i * 0.087 + distanceRef.current * 0.025) % 1);
        const x = w * 0.5 + side * (w * (0.36 + z * 0.28));
        const y = horizon + z * z * (h - horizon);
        const size = 8 + z * 45;
        ctx.fillRect(x - size * 0.12, y - size * 0.8, size * 0.24, size);
        ctx.fillStyle = side < 0 ? "#1e5940" : "#28684a";
        ctx.beginPath();
        ctx.arc(x, y - size * 0.72, size * 0.58, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#4e3426";
      }
    };

    const drawRoad = (w: number, h: number) => {
      const horizon = h * 0.38;
      ctx.fillStyle = "#a57b4d";
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - w * 0.12, horizon);
      ctx.lineTo(w * 0.5 + w * 0.12, horizon);
      ctx.lineTo(w * 0.5 + w * 0.41, h);
      ctx.lineTo(w * 0.5 - w * 0.41, h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(73, 49, 31, .55)";
      ctx.lineWidth = 3;
      [-0.42, 0, 0.42].forEach((laneOffset) => {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + laneOffset * w * 0.12, horizon);
        ctx.lineTo(w * 0.5 + laneOffset * w * 0.55, h);
        ctx.stroke();
      });

      ctx.strokeStyle = "rgba(255, 230, 170, .18)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const z = ((i / 12 + (distanceRef.current * 0.035) % 1) % 1);
        const y = horizon + z * z * (h - horizon);
        ctx.beginPath();
        ctx.moveTo(w * 0.5 - (w * (0.12 + z * 0.29)), y);
        ctx.lineTo(w * 0.5 + (w * (0.12 + z * 0.29)), y);
        ctx.stroke();
      }
    };

    const drawCoin = (entity: Entity, w: number, h: number) => {
      const x = laneX(entity.lane, entity.z, w);
      const y = h * 0.38 + entity.z * entity.z * (h - h * 0.38) - 42 * entity.z;
      const size = 7 + entity.z * 26;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(distanceRef.current * 0.08);
      ctx.fillStyle = "#ffd84a";
      ctx.strokeStyle = "#fff1a1";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.62, size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const drawObstacle = (entity: Entity, w: number, h: number) => {
      const x = laneX(entity.lane, entity.z, w);
      const baseY = h * 0.38 + entity.z * entity.z * (h - h * 0.38);
      const size = 10 + entity.z * 70;

      if (entity.type === "barrier") {
        ctx.fillStyle = "#7d3028";
        ctx.fillRect(x - size * 0.58, baseY - size * 0.72, size * 1.16, size * 0.72);
        ctx.fillStyle = "#d89b45";
        ctx.fillRect(x - size * 0.5, baseY - size * 0.62, size, size * 0.12);
        ctx.fillRect(x - size * 0.5, baseY - size * 0.35, size, size * 0.12);
      } else if (entity.type === "log") {
        ctx.fillStyle = "#5a3523";
        ctx.beginPath();
        ctx.roundRect(x - size * 0.62, baseY - size * 0.36, size * 1.24, size * 0.36, size * 0.12);
        ctx.fill();
        ctx.fillStyle = "#96704e";
        ctx.beginPath();
        ctx.arc(x - size * 0.58, baseY - size * 0.18, size * 0.18, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = "#50301f";
        ctx.lineWidth = Math.max(5, size * 0.11);
        ctx.beginPath();
        ctx.moveTo(x - size * 0.7, baseY - size * 0.12);
        ctx.lineTo(x + size * 0.7, baseY - size * 0.12);
        ctx.stroke();
        ctx.lineWidth = Math.max(3, size * 0.06);
        ctx.beginPath();
        ctx.moveTo(x - size * 0.7, baseY - size * 0.12);
        ctx.lineTo(x - size * 0.92, baseY - size * 0.45);
        ctx.moveTo(x + size * 0.7, baseY - size * 0.12);
        ctx.lineTo(x + size * 0.92, baseY - size * 0.45);
        ctx.stroke();
      }
    };

    const drawPlayer = (w: number, h: number) => {
      const x = laneX(laneRef.current, 0.88, w);
      const groundY = h * 0.38 + 0.88 * 0.88 * (h - h * 0.38);
      const y = groundY - jumpRef.current;
      const size = Math.min(w, h) * 0.075;
      ctx.save();
      ctx.translate(x, y);
      if (slideRef.current > 0) {
        ctx.rotate(-0.85);
        ctx.translate(-size * 0.15, size * 0.15);
      }
      ctx.fillStyle = "rgba(0,0,0,.18)";
      ctx.beginPath();
      ctx.ellipse(0, size * 0.62, size * 0.65, size * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#b56a43";
      ctx.beginPath();
      ctx.arc(0, -size * 0.7, size * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#202b3d";
      ctx.beginPath();
      ctx.moveTo(-size * 0.48, -size * 0.38);
      ctx.quadraticCurveTo(0, -size * 0.65, size * 0.48, -size * 0.38);
      ctx.lineTo(size * 0.38, size * 0.42);
      ctx.quadraticCurveTo(0, size * 0.62, -size * 0.38, size * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#e7b16d";
      ctx.fillRect(-size * 0.42, size * 0.35, size * 0.22, size * 0.48);
      ctx.fillRect(size * 0.20, size * 0.35, size * 0.22, size * 0.48);
      ctx.fillStyle = "#a9c7e8";
      ctx.beginPath();
      ctx.moveTo(-size * 0.48, -size * 0.38);
      ctx.lineTo(-size * 0.25, size * 0.08);
      ctx.lineTo(-size * 0.1, -size * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const update = (dt: number) => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (runningRef.current) {
        distanceRef.current += speedRef.current * dt * 100;
        speedRef.current = Math.min(0.82, 0.42 + distanceRef.current / 9000);
        spawnRef.current -= dt;
        if (spawnRef.current <= 0) {
          spawnEntity();
          spawnRef.current = Math.max(0.38, 0.78 - distanceRef.current / 12000);
        }

        if (jumpVelocityRef.current !== 0 || jumpRef.current > 0) {
          jumpVelocityRef.current -= 980 * dt;
          jumpRef.current += jumpVelocityRef.current * dt;
          if (jumpRef.current <= 0) {
            jumpRef.current = 0;
            jumpVelocityRef.current = 0;
          }
        }
        if (slideRef.current > 0) slideRef.current -= dt;

        const playerJumpPx = jumpRef.current;
        const playerSliding = slideRef.current > 0;
        entitiesRef.current.forEach((entity) => {
          entity.z += speedRef.current * dt;
          if (!entity.collected && entity.z > 0.82 && entity.z < 1.02 && entity.lane === laneRef.current) {
            if (entity.type === "coin") {
              entity.collected = true;
              coinsRef.current += 1;
            } else if (entity.type === "barrier" && playerJumpPx < height * 0.09) {
              endRun();
            } else if (entity.type === "log" && playerJumpPx < height * 0.08) {
              endRun();
            } else if (entity.type === "branch" && !playerSliding) {
              endRun();
            }
          }
        });
        entitiesRef.current = entitiesRef.current.filter((entity) => entity.z < 1.12 && !entity.collected);

        setStats((old) => {
          const score = Math.floor(distanceRef.current);
          if (old.score === score && old.coins === coinsRef.current) return old;
          return { ...old, score, coins: coinsRef.current, speed: speedRef.current / 0.42 };
        });
      }
    };

    const render = (time: number) => {
      const dt = Math.min((time - (lastTimeRef.current || time)) / 1000, 0.035);
      lastTimeRef.current = time;
      update(dt);
      drawBackground(canvas.clientWidth, canvas.clientHeight);
      drawRoad(canvas.clientWidth, canvas.clientHeight);

      [...entitiesRef.current].sort((a, b) => a.z - b.z).forEach((entity) => {
        if (entity.type === "coin") drawCoin(entity, canvas.clientWidth, canvas.clientHeight);
        else drawObstacle(entity, canvas.clientWidth, canvas.clientHeight);
      });
      drawPlayer(canvas.clientWidth, canvas.clientHeight);
      frameRef.current = requestAnimationFrame(render);
    };
    frameRef.current = requestAnimationFrame(render);
    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(frameRef.current);
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent) => {
    pointerRef.current = { x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: ReactPointerEvent) => {
    if (!pointerRef.current) return;
    const dx = event.clientX - pointerRef.current.x;
    const dy = event.clientY - pointerRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 28) moveLane(dx > 0 ? 1 : -1);
    else if (Math.abs(dy) > 28) dy < 0 ? jump() : slide();
    pointerRef.current = null;
  };

  return (
    <main className="run-shell" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
      <canvas ref={canvasRef} className="run-canvas" />

      <header className="run-hud">
        <div className="hud-brand">
          <span className="brand-mark">S</span>
          <span>SUNSET<br /><b>RUN</b></span>
        </div>
        <div className="hud-stats">
          <div><small>DISTANCE</small><strong>{stats.score.toLocaleString()}m</strong></div>
          <div><small>COINS</small><strong><span className="coin-dot" /> {stats.coins}</strong></div>
        </div>
      </header>

      <button
        className="pause-button"
        aria-label={paused ? "Resume" : "Pause"}
        onClick={(event) => {
          event.stopPropagation();
          if (!runningRef.current) return;
          runningRef.current = false;
          setPaused(true);
        }}
      >
        {paused ? "▶" : "Ⅱ"}
      </button>

      {paused && (
        <div className="run-overlay pause-overlay" onPointerDown={(event) => event.stopPropagation()}>
          <p className="eyebrow">EXPEDITION PAUSED</p>
          <h1>Take a breath</h1>
          <button className="primary-button" onClick={() => { runningRef.current = true; setPaused(false); }}>
            Continue run
          </button>
        </div>
      )}

      {!running && !paused && (
        <div className="run-overlay" onPointerDown={(event) => event.stopPropagation()}>
          {stats.score > 0 ? (
            <>
              <p className="eyebrow">RUN COMPLETE</p>
              <h1>{stats.score.toLocaleString()} <small>meters</small></h1>
              <div className="result-row">
                <span>Coins <b>{stats.coins}</b></span>
                <span>Best <b>{stats.best.toLocaleString()}m</b></span>
              </div>
            </>
          ) : (
            <>
              <p className="eyebrow">AN ENDLESS ADVENTURE</p>
              <h1>Sunset Run</h1>
              <p className="intro">Race down the ancient trail. Leap over ruins, duck beneath branches, and collect every coin.</p>
            </>
          )}
          <button className="primary-button" onClick={startRun}>
            {stats.score > 0 ? "Run again" : "Start run"} <span>→</span>
          </button>
          <p className="controls">Swipe or use <b>← ↑ ↓ →</b></p>
        </div>
      )}

      <div className="speed-meter" aria-label={`Speed ${stats.speed.toFixed(1)} times`}>
        <div style={{ height: `${Math.min(100, 18 + stats.speed * 24)}%` }} />
      </div>
    </main>
  );
}
