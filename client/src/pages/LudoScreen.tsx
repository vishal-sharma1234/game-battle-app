import { useMemo, useState } from "react";
interface Props { onBack: () => void }
const colors=["#dc2626","#16a34a","#eab308","#2563eb"];
const names=["Red","Green","Yellow","Blue"];
const starts=[0,13,26,39];
const path=Array.from({length:52},(_,i)=>({x:((i*7)%13),y:Math.floor(i/13)*3+5}));
type Token={pos:number};
export default function LudoScreen({onBack}:Props){
 const [count,setCount]=useState(4),[turn,setTurn]=useState(0),[dice,setDice]=useState(0),[tokens,setTokens]=useState<Token[][]>(Array.from({length:4},()=>Array.from({length:4},()=>({pos:-1})))),[message,setMessage]=useState("Roll a 6 to bring a token out.");
 const players=useMemo(()=>names.slice(0,count),[count]);
 const roll=()=>{if(dice!==0)return;const n=1+Math.floor(Math.random()*6);setDice(n);setMessage(`${names[turn]} rolled ${n}. Choose a token.`);};
 const move=(idx:number)=>{if(!dice)return;const current=tokens[turn][idx];if(current.pos===-1&&dice!==6){setMessage("You need a 6 to leave the home.");return;}const next=current.pos===-1?0:current.pos+dice;if(next>57){setMessage("That token needs an exact roll to finish.");return;}const copy=tokens.map(a=>a.map(t=>({...t})));copy[turn][idx].pos=next;
  if(next<52){const global=(starts[turn]+next)%52;for(let p=0;p<count;p++){if(p===turn)continue;for(const t of copy[p])if(t.pos>=0&&t.pos<52&&(starts[p]+t.pos)%52===global){t.pos=-1;setMessage(`${names[turn]} captured ${names[p]}!`);}}}
  setTokens(copy);if(copy[turn].every(t=>t.pos===57)){setMessage(`${names[turn]} wins the game!`);setDice(0);return;}
  if(dice!==6)setTurn((turn+1)%count);setDice(0);if(dice!==6)setMessage(`${names[(turn+1)%count]}'s turn.`);else setMessage("Six! Roll again.");
 };
 const reset=()=>{setTokens(Array.from({length:4},()=>Array.from({length:4},()=>({pos:-1}))));setTurn(0);setDice(0);setMessage("New game. Roll a 6 to start.");};
 return <main className="mx-auto min-h-dvh max-w-3xl px-4 py-5 text-white"><header className="mb-5 flex items-center justify-between"><button onClick={onBack} className="rounded-xl border border-white/15 px-4 py-2">← Games</button><b className="text-emerald-300">CLASSIC LUDO</b><button onClick={reset} className="rounded-xl bg-zinc-800 px-3 py-2 text-sm">New game</button></header>
 <div className="mb-4 flex flex-wrap items-center justify-center gap-2">{[2,3,4].map(n=><button key={n} onClick={()=>{setCount(n);reset();}} className={`rounded-lg px-4 py-2 text-sm font-bold ${count===n?"bg-emerald-400 text-black":"bg-zinc-800"}`}>{n} Players</button>)}</div>
 <div className="mx-auto grid max-w-[540px] grid-cols-3 grid-rows-3 overflow-hidden rounded-2xl border-4 border-zinc-700 bg-white aspect-square">
  <div className="relative flex flex-wrap content-center justify-center gap-2 bg-red-600 p-3">{tokens[0].map((t,i)=><button key={i} onClick={()=>move(i)} className="grid h-9 w-9 place-items-center rounded-full border-4 border-white bg-red-950 text-xs">{t.pos<0?"●":i+1}</button>)}</div>
  <div className="grid place-items-center bg-zinc-100 text-3xl">▲</div>
  <div className="relative flex flex-wrap content-center justify-center gap-2 bg-green-600 p-3">{tokens[1].map((t,i)=><button key={i} onClick={()=>move(i)} className="grid h-9 w-9 place-items-center rounded-full border-4 border-white bg-green-950 text-xs">{t.pos<0?"●":i+1}</button>)}</div>
  <div className="grid place-items-center bg-zinc-100 text-3xl">◀</div><div className="grid place-items-center bg-gradient-to-br from-red-500 via-yellow-400 to-blue-600 text-4xl">★</div><div className="grid place-items-center bg-zinc-100 text-3xl">▶</div>
  <div className="relative flex flex-wrap content-center justify-center gap-2 bg-yellow-500 p-3">{tokens[2].map((t,i)=><button key={i} onClick={()=>move(i)} className="grid h-9 w-9 place-items-center rounded-full border-4 border-white bg-yellow-800 text-xs">{t.pos<0?"●":i+1}</button>)}</div>
  <div className="grid place-items-center bg-zinc-100 text-3xl">▼</div>
  <div className="relative flex flex-wrap content-center justify-center gap-2 bg-blue-600 p-3">{tokens[3].map((t,i)=><button key={i} onClick={()=>move(i)} className="grid h-9 w-9 place-items-center rounded-full border-4 border-white bg-blue-950 text-xs">{t.pos<0?"●":i+1}</button>)}</div>
 </div>
 <div className="mx-auto mt-5 max-w-md rounded-2xl border border-white/10 bg-zinc-900 p-4 text-center"><p className="text-sm text-zinc-400">Current turn</p><h2 className="mt-1 text-xl font-black" style={{color:colors[turn]}}>{names[turn]}</h2><p className="my-3 text-sm">{message}</p><button onClick={roll} disabled={dice!==0} className="rounded-xl bg-emerald-400 px-8 py-3 text-lg font-black text-black disabled:opacity-40">{dice||"ROLL DICE 🎲"}</button><div className="mt-3 grid grid-cols-4 gap-2">{players.map((p,i)=><div key={p} className="rounded-lg bg-black/30 p-2 text-xs" style={{borderBottom:`3px solid ${colors[i]}`}}>{p}<br/>{tokens[i].filter(t=>t.pos===57).length}/4 home</div>)}</div></div>
 <p className="mt-3 text-center text-xs text-zinc-500">Local pass-and-play prototype. Tap one of the current player's four tokens after rolling. A 6 brings a token out; land on an opponent to send it home.</p></main>;
}