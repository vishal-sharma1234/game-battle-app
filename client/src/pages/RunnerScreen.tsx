import { useEffect, useRef, useState } from "react";

interface Props { onBack: () => void }
type Obstacle = { id: number; lane: number; kind: "rock" | "barrier" | "gap"; z: number };
const lanes = [-1, 0, 1];

export default function RunnerScreen({ onBack }: Props) {
  const [lane, setLane] = useState(0);
  const [jumping, setJumping] = useState(false);
  const [sliding, setSliding] = useState(false);
  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [distance, setDistance] = useState(0);
  const [coins, setCoins] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [obstacles, setObstacles] = useState<Obstacle[]>([]);
  const [notice, setNotice] = useState("Tap START to run");
  const nextId = useRef(1);
  const laneRef = useRef(0);
  const actionRef = useRef<"run" | "jump" | "slide">("run");

  const start = () => {
    setLane(0); laneRef.current = 0; setDistance(0); setCoins(0); setSpeed(1);
    setObstacles([]); setGameOver(false); setRunning(true); setNotice("Swipe or use arrow keys!");
  };
  const moveLane = (delta: number) => {
    if (!running || gameOver) return;
    const next = Math.max(-1, Math.min(1, laneRef.current + delta));
    laneRef.current = next; setLane(next);
  };
  const act = (action: "jump" | "slide") => {
    if (!running || gameOver) return;
    actionRef.current = action;
    if (action === "jump") { setJumping(true); setSliding(false); }
    else { setSliding(true); setJumping(false); }
    window.setTimeout(() => {
      actionRef.current = "run"; setJumping(false); setSliding(false);
    }, 650);
  };

  useEffect(() => {
    if (!running || gameOver) return;
    const key = (e: KeyboardEvent) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)) e.preventDefault();
      if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") moveLane(-1);
      if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") moveLane(1);
      if (e.key === "ArrowUp" || e.key === " ") act("jump");
      if (e.key === "ArrowDown") act("slide");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [running, gameOver]);

  useEffect(() => {
    if (!running || gameOver) return;
    const timer = window.setInterval(() => {
      setDistance(d => {
        const next = d + Math.round(1.2 * speed);
        if (next % 85 === 0) setSpeed(s => Math.min(2.5, s + 0.08));
        return next;
      });
      setObstacles(old => {
        let hit = false;
        const moved = old.map(o => ({ ...o, z: o.z + 7 * speed })).filter(o => {
          if (o.z > 82 && o.z < 100 && o.lane === laneRef.current) {
            const safe = (o.kind === "gap" && actionRef.current === "jump") ||
              (o.kind === "barrier" && actionRef.current === "slide") ||
              (o.kind === "rock" && laneRef.current !== o.lane);
            if (!safe) hit = true;
          }
          return o.z < 110;
        });
        if (hit) { setGameOver(true); setRunning(false); setNotice("You hit an obstacle!"); }
        if (Math.random() < 0.12) moved.push({ id: nextId.current++, lane: lanes[Math.floor(Math.random() * 3)], kind: (["rock", "barrier", "gap"] as const)[Math.floor(Math.random() * 3)], z: 0 });
        return moved;
      });
      if (Math.random() < 0.22) setCoins(c => c + 1);
    }, 100);
    return () => window.clearInterval(timer);
  }, [running, gameOver, speed]);

  const touchStart = useRef<{x:number;y:number}|null>(null);
  return <main className="mx-auto min-h-dvh max-w-3xl px-4 py-5 text-white">
    <style>{`@keyframes boy-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}@keyframes boy-leg-left{0%,100%{transform:rotate(24deg);transform-origin:51px 125px}50%{transform:rotate(-24deg);transform-origin:51px 125px}}@keyframes boy-leg-right{0%,100%{transform:rotate(-24deg);transform-origin:70px 125px}50%{transform:rotate(24deg);transform-origin:70px 125px}}@keyframes boy-arm-left{0%,100%{transform:rotate(-22deg);transform-origin:45px 57px}50%{transform:rotate(22deg);transform-origin:45px 57px}}@keyframes boy-arm-right{0%,100%{transform:rotate(22deg);transform-origin:75px 57px}50%{transform:rotate(-22deg);transform-origin:75px 57px}}.boy-running .boy-bob{animation:boy-bob .28s ease-in-out infinite}.boy-running .boy-left-leg{animation:boy-leg-left .28s ease-in-out infinite}.boy-running .boy-right-leg{animation:boy-leg-right .28s ease-in-out infinite}.boy-running .boy-left-arm{animation:boy-arm-left .28s ease-in-out infinite}.boy-running .boy-right-arm{animation:boy-arm-right .28s ease-in-out infinite}`}</style>
    <header className="mb-4 flex items-center justify-between"><button onClick={onBack} className="rounded-xl border border-white/15 px-4 py-2">← Games</button><b className="text-amber-300">TEMPLE DASH</b><span className="text-sm">🪙 {coins}</span></header>
    <div className="mb-3 flex justify-between rounded-xl bg-zinc-900 px-4 py-3 text-sm"><span>Distance <b>{distance} m</b></span><span>Best run <b>{Math.max(distance, Number(localStorage.getItem("temple-best") || 0))} m</b></span></div>
    <section onTouchStart={e => { const t=e.touches[0]; touchStart.current={x:t.clientX,y:t.clientY}; }} onTouchEnd={e => { if(!touchStart.current)return; const t=e.changedTouches[0], dx=t.clientX-touchStart.current.x, dy=t.clientY-touchStart.current.y; if(Math.abs(dx)>25)moveLane(dx>0?1:-1); else if(Math.abs(dy)>25)act(dy<0?"jump":"slide"); touchStart.current=null; }} className="relative mx-auto h-[min(66vh,560px)] min-h-[420px] overflow-hidden rounded-[2rem] border-4 border-amber-900/70 bg-gradient-to-b from-sky-300 via-orange-200 to-emerald-900" style={{touchAction:"none"}}>
      <div className="absolute inset-x-0 top-0 h-1/2 bg-[radial-gradient(circle_at_50%_20%,#fff7b2_0,transparent_20%),linear-gradient(#7dd3fc,#fbbf24)]"/>
      <div className="absolute bottom-0 left-1/2 h-[90%] w-[150%] -translate-x-1/2 [clip-path:polygon(39%_0,61%_0,100%_100%,0_100%)] bg-gradient-to-b from-amber-700 to-stone-950"/>
      <div className="absolute bottom-0 left-1/2 h-[90%] w-[150%] -translate-x-1/2 [clip-path:polygon(39%_0,61%_0,100%_100%,0_100%)] opacity-40" style={{backgroundImage:"repeating-linear-gradient(90deg,transparent 0 32%,#fcd34d 33% 34%,transparent 35% 66%,#fcd34d 67% 68%,transparent 69%)"}}/>
      <div className="absolute left-3 top-3 rounded-lg bg-black/35 px-3 py-2 text-xs font-bold">🏃 RUN • SURVIVE</div>
      {obstacles.map(o=><div key={o.id} className="absolute z-10 text-3xl transition-none" style={{left:`calc(50% + ${o.lane*24}% - 16px)`,top:`${Math.min(83,o.z)}%`,transform:`scale(${0.35+o.z/100})`}}>{o.kind==="rock"?"🪨":o.kind==="barrier"?"🚧":"🕳️"}</div>)}
      <div className={"absolute bottom-[10%] left-1/2 z-20 h-32 w-24 -translate-x-1/2 drop-shadow-2xl " + (running && !gameOver && !jumping && !sliding ? "boy-running" : "")} style={{transform:"translateX(calc(-50% + " + (lane*85) + "px)) " + (jumping?"translateY(-75px) rotate(-12deg)":sliding?"translateY(25px) scaleY(.55)":"translateY(0)")}}><svg viewBox="0 0 120 170" className="h-full w-full overflow-visible" role="img" aria-label="Boy running away from the camera"><defs><linearGradient id="boy-shirt" x1="0" x2="1"><stop stopColor="#2563eb"/><stop offset="1" stopColor="#1e40af"/></linearGradient><linearGradient id="boy-pants" x1="0" x2="1"><stop stopColor="#334155"/><stop offset="1" stopColor="#0f172a"/></linearGradient></defs><g className="boy-bob"><ellipse cx="60" cy="161" rx="35" ry="7" fill="#000" opacity=".25"/><g className="boy-left-arm"><path d="M42 54 Q27 65 25 88 L35 96 Q47 78 52 66" fill="#c78355" stroke="#7c3f28" strokeWidth="3"/><path d="M23 84 Q16 91 21 99 L34 99 L38 91" fill="#c78355"/></g><g className="boy-right-arm"><path d="M78 54 Q94 65 96 88 L86 96 Q74 78 69 66" fill="#c78355" stroke="#7c3f28" strokeWidth="3"/><path d="M98 84 Q105 91 100 99 L87 99 L83 91" fill="#c78355"/></g><path d="M43 45 Q60 37 77 45 L83 91 Q60 103 37 91 Z" fill="url(#boy-shirt)" stroke="#172554" strokeWidth="3"/><path d="M51 49 L60 57 L69 49" fill="none" stroke="#93c5fd" strokeWidth="3"/><path d="M43 91 Q60 98 77 91 L82 126 L63 131 L59 111 L55 131 L36 126 Z" fill="url(#boy-pants)" stroke="#0f172a" strokeWidth="3"/><g className="boy-left-leg"><path d="M43 121 L59 125 L52 151 L39 153 Z" fill="#475569" stroke="#0f172a" strokeWidth="3"/><path d="M38 147 L53 147 L49 160 L29 160 Q25 154 38 147" fill="#e2e8f0" stroke="#0f172a" strokeWidth="3"/></g><g className="boy-right-leg"><path d="M62 125 L79 121 L84 151 L70 154 Z" fill="#475569" stroke="#0f172a" strokeWidth="3"/><path d="M70 148 L85 146 Q98 152 91 160 L70 160 Z" fill="#e2e8f0" stroke="#0f172a" strokeWidth="3"/></g><ellipse cx="60" cy="28" rx="17" ry="20" fill="#c78355" stroke="#7c3f28" strokeWidth="3"/><path d="M43 27 Q39 4 58 7 Q77 4 78 27 L73 19 Q61 24 47 17 Z" fill="#25180f"/></g></svg></div>
      <div className="absolute inset-x-0 bottom-3 z-30 flex justify-center gap-2 text-xs font-bold"><span className="rounded bg-black/40 px-3 py-1">← → CHANGE LANE</span><span className="rounded bg-black/40 px-3 py-1">↑ JUMP</span><span className="rounded bg-black/40 px-3 py-1">↓ SLIDE</span></div>
      {!running && <div className="absolute inset-0 z-40 grid place-items-center bg-black/55 p-5 text-center"><div><div className="text-6xl">{gameOver?"💥":"🏛️"}</div><h1 className="mt-3 text-3xl font-black">{gameOver?"Run over":"Temple Dash"}</h1><p className="mt-2 text-sm text-white/80">{gameOver?`You ran ${distance} metres and collected ${coins} coins.`:notice}</p><button onClick={()=>{if(gameOver){const best=Math.max(distance,Number(localStorage.getItem("temple-best")||0));localStorage.setItem("temple-best",String(best));}start();}} className="mt-5 rounded-xl bg-amber-400 px-8 py-3 font-black text-black">{gameOver?"RUN AGAIN":"START RUNNING"}</button></div></div>}
    </section>
    <div className="mt-4 grid grid-cols-4 gap-2"><button onClick={()=>moveLane(-1)} className="rounded-xl bg-zinc-800 py-4 font-bold">← LANE</button><button onClick={()=>act("jump")} className="rounded-xl bg-sky-700 py-4 font-bold">⬆ JUMP</button><button onClick={()=>act("slide")} className="rounded-xl bg-orange-700 py-4 font-bold">⬇ SLIDE</button><button onClick={()=>moveLane(1)} className="rounded-xl bg-zinc-800 py-4 font-bold">LANE →</button></div>
    <p className="mt-3 text-center text-xs text-zinc-400">Use arrow keys or swipe. Switch between 3 lanes, jump gaps, slide under barriers and avoid rocks.</p>
  </main>;
}