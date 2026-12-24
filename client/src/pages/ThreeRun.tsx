import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import * as THREE from "three";

type Lane = -1 | 0 | 1;
type EntityType = "coin" | "barrier" | "log" | "branch";

interface Entity {
  lane: Lane;
  z: number;
  type: EntityType;
  object: THREE.Object3D;
  collected?: boolean;
}

interface RunStats {
  score: number;
  coins: number;
  speed: number;
  best: number;
}

const STORAGE_KEY = "sunset-run-best";
const laneX = (lane: Lane) => lane * 2.15;

export default function ThreeRun() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const runningRef = useRef(false);
  const laneRef = useRef<Lane>(0);
  const jumpRef = useRef(0);
  const jumpVelocityRef = useRef(0);
  const slideRef = useRef(0);
  const entitiesRef = useRef<Entity[]>([]);
  const distanceRef = useRef(0);
  const coinsRef = useRef(0);
  const speedRef = useRef(9);
  const spawnRef = useRef(0.8);
  const objectsRef = useRef<{
    scene: THREE.Scene;
    runner: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
  } | null>(null);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [stats, setStats] = useState<RunStats>(() => ({
    score: 0,
    coins: 0,
    speed: 1,
    best: Number(localStorage.getItem(STORAGE_KEY) || 0),
  }));

  const endRun = () => {
    runningRef.current = false;
    setRunning(false);
    const finalScore = Math.floor(distanceRef.current);
    setStats((old) => {
      const best = Math.max(old.best, finalScore);
      localStorage.setItem(STORAGE_KEY, String(best));
      return { ...old, score: finalScore, coins: coinsRef.current, speed: speedRef.current / 9, best };
    });
  };

  const startRun = () => {
    laneRef.current = 0;
    jumpRef.current = 0;
    jumpVelocityRef.current = 0;
    slideRef.current = 0;
    const objects = objectsRef.current;
    if (objects) {
      entitiesRef.current.forEach((entity) => objects.scene.remove(entity.object));
      objects.runner.position.set(0, 0, 5);
      objects.runner.rotation.set(0, 0, 0);
    }
    entitiesRef.current = [];
    distanceRef.current = 0;
    coinsRef.current = 0;
    speedRef.current = 9;
    spawnRef.current = 0.8;
    runningRef.current = true;
    setPaused(false);
    setRunning(true);
    setStats((old) => ({ ...old, score: 0, coins: 0, speed: 1 }));
  };

  const moveLane = (direction: -1 | 1) => {
    laneRef.current = Math.max(-1, Math.min(1, laneRef.current + direction)) as Lane;
  };
  const jump = () => {
    if (jumpRef.current <= 0.02) jumpVelocityRef.current = 8;
  };
  const slide = () => {
    if (jumpRef.current < 0.2) slideRef.current = 0.72;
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

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#87b6a2");
    scene.fog = new THREE.Fog("#87b6a2", 36, 94);

    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 160);
    camera.position.set(0, 5.2, 10.8);
    camera.lookAt(0, 1.2, -8);

    scene.add(new THREE.HemisphereLight("#ffe6ad", "#345640", 2.2));
    const sun = new THREE.DirectionalLight("#fff1ba", 3.3);
    sun.position.set(-12, 18, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(8.2, 160),
      new THREE.MeshStandardMaterial({ color: "#9f8461", roughness: 0.95 }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.z = -64;
    road.receiveShadow = true;
    scene.add(road);

    [-1.075, 1.075].forEach((x) => {
      const divider = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.018, 150),
        new THREE.MeshStandardMaterial({ color: "#bba67e", roughness: 1 }),
      );
      divider.position.set(x, 0.012, -61);
      scene.add(divider);
    });

    const scenery: THREE.Object3D[] = [];
    for (let i = 0; i < 22; i++) {
      [-1, 1].forEach((side) => {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.28, 3.8, 7),
          new THREE.MeshStandardMaterial({ color: "#4d3525", roughness: 1 }),
        );
        trunk.position.y = 1.9;
        trunk.castShadow = true;
        tree.add(trunk);
        const crown = new THREE.Mesh(
          new THREE.IcosahedronGeometry(1.35, 1),
          new THREE.MeshStandardMaterial({
            color: i % 3 === 0 ? "#315e40" : "#3f7049",
            roughness: 1,
          }),
        );
        crown.position.y = 4.2;
        crown.scale.set(1.15, 0.85, 1);
        crown.castShadow = true;
        tree.add(crown);
        tree.position.set(side * (5.3 + (i % 4) * 0.35), 0, -i * 7.2);
        scene.add(tree);
        scenery.push(tree);
      });
    }

    for (let i = 0; i < 8; i++) {
      [-1, 1].forEach((side) => {
        const arch = new THREE.Group();
        const material = new THREE.MeshStandardMaterial({ color: "#767963", roughness: 0.9 });
        [side * 4.1, side * 5.2].forEach((x) => {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.5, 0.7), material);
          pillar.position.set(x, 1.75, 0);
          pillar.castShadow = true;
          arch.add(pillar);
        });
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 0.75), material);
        lintel.position.set(side * 4.65, 3.35, 0);
        lintel.castShadow = true;
        arch.add(lintel);
        arch.position.z = -28 - i * 15;
        scene.add(arch);
        scenery.push(arch);
      });
    }

    const runner = new THREE.Group();
    runner.position.set(0, 0, 5);
    const skin = new THREE.MeshStandardMaterial({ color: "#bd774e", roughness: 0.85 });
    const shirt = new THREE.MeshStandardMaterial({ color: "#e8c26a", roughness: 0.75 });
    const pants = new THREE.MeshStandardMaterial({ color: "#3f4a59", roughness: 0.9 });
    const boots = new THREE.MeshStandardMaterial({ color: "#4a3023", roughness: 1 });

    const hat = new THREE.MeshStandardMaterial({ color: "#6f4c2f", roughness: 0.9 });
    const scarf = new THREE.MeshStandardMaterial({ color: "#b84b38", roughness: 0.85 });
    const leather = new THREE.MeshStandardMaterial({ color: "#713e27", roughness: 0.95 });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.72, 5, 8), shirt);
    torso.position.y = 1.55;
    torso.castShadow = true;
    runner.add(torso);

    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.68, 0.12), leather);
    vest.position.set(0, 1.58, -0.36);
    vest.castShadow = true;
    runner.add(vest);

    const scarfMesh = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 8, 16), scarf);
    scarfMesh.position.y = 2.05;
    scarfMesh.rotation.x = Math.PI / 2;
    scarfMesh.castShadow = true;
    runner.add(scarfMesh);

    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.07), scarf);
    scarfTail.position.set(0.24, 1.78, -0.42);
    scarfTail.rotation.z = -0.18;
    scarfTail.castShadow = true;
    runner.add(scarfTail);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), skin);
    head.position.y = 2.45;
    head.scale.set(0.92, 1.05, 0.92);
    head.castShadow = true;
    runner.add(head);

    [-0.115, 0.115].forEach((x) => {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 8, 6),
        new THREE.MeshStandardMaterial({ color: "#24180f", roughness: 0.7 }),
      );
      eye.position.set(x, 2.49, -0.315);
      runner.add(eye);
    });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 8), skin);
    nose.position.set(0, 2.42, -0.37);
    nose.rotation.x = -Math.PI / 2;
    runner.add(nose);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
      new THREE.MeshStandardMaterial({ color: "#2b1b15", roughness: 1 }),
    );
    hair.position.y = 2.64;
    hair.castShadow = true;
    runner.add(hair);

    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 0.22, 16), hat);
    hatCrown.position.y = 2.74;
    hatCrown.castShadow = true;
    runner.add(hatCrown);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.045, 20), hat);
    hatBrim.position.y = 2.62;
    hatBrim.scale.z = 0.82;
    hatBrim.castShadow = true;
    runner.add(hatBrim);

    const satchelStrap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.45, 0.06), leather);
    satchelStrap.position.set(-0.22, 1.48, -0.43);
    satchelStrap.rotation.z = -0.58;
    satchelStrap.castShadow = true;
    runner.add(satchelStrap);

    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.22), leather);
    satchel.position.set(0.42, 1.38, -0.48);
    satchel.rotation.z = 0.08;
    satchel.castShadow = true;
    runner.add(satchel);

    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.78, 0.38), pants);
    backpack.position.set(0, 1.48, 0.34);
    backpack.castShadow = true;
    runner.add(backpack);

    const makeArm = (side: number) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.48, 1.83, 0);
      const part = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.55, 4, 8), skin);
      part.position.y = -0.25;
      part.castShadow = true;
      arm.add(part);
      const wrist = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, 10, 8),
        new THREE.MeshStandardMaterial({ color: "#5f6f4d", roughness: 0.9 }),
      );
      wrist.position.set(0, -0.64, 0);
      wrist.scale.set(1, 0.75, 1);
      wrist.castShadow = true;
      arm.add(wrist);
      return arm;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    runner.add(leftArm, rightArm);

    const makeLeg = (side: number) => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.22, 1.05, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.58, 4, 8), pants);
      upper.position.y = -0.38;
      upper.castShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.48), boots);
      foot.position.set(0, -0.77, -0.09);
      foot.castShadow = true;
      leg.add(upper, foot);
      const kneeWrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10),
        new THREE.MeshStandardMaterial({ color: "#b5a36a", roughness: 0.95 }),
      );
      kneeWrap.position.y = -0.36;
      kneeWrap.castShadow = true;
      leg.add(kneeWrap);
      return leg;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    runner.add(leftLeg, rightLeg);
    scene.add(runner);
    objectsRef.current = { scene, runner, leftArm, rightArm, leftLeg, rightLeg };

    const createCoin = () => {
      const group = new THREE.Group();
      const coin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.09, 20),
        new THREE.MeshStandardMaterial({
          color: "#ffd84a",
          emissive: "#8a5a00",
          emissiveIntensity: 0.25,
          metalness: 0.72,
          roughness: 0.22,
        }),
      );
      coin.rotation.z = Math.PI / 2;
      coin.castShadow = true;
      group.add(coin);
      return group;
    };
    const createBarrier = () => {
      const group = new THREE.Group();
      const wood = new THREE.MeshStandardMaterial({ color: "#72402d", roughness: 0.9 });
      for (let i = 0; i < 3; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.28, 0.18), wood);
        plank.position.y = 0.55 + i * 0.42;
        plank.castShadow = true;
        group.add(plank);
      }
      [-0.82, 0.82].forEach((x) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.55, 0.18), wood);
        post.position.set(x, 0.78, 0);
        post.castShadow = true;
        group.add(post);
      });
      return group;
    };
    const createLog = () => {
      const group = new THREE.Group();
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.48, 2.15, 10),
        new THREE.MeshStandardMaterial({ color: "#6b442d", roughness: 1 }),
      );
      log.rotation.z = Math.PI / 2;
      log.position.y = 0.48;
      log.castShadow = true;
      group.add(log);
      return group;
    };
    const createBranch = () => {
      const group = new THREE.Group();
      const branch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.16, 3.8, 8),
        new THREE.MeshStandardMaterial({ color: "#513723", roughness: 1 }),
      );
      branch.rotation.z = Math.PI / 2;
      branch.position.y = 2.15;
      branch.castShadow = true;
      group.add(branch);
      return group;
    };

    const spawnEntity = () => {
      const lanes: Lane[] = [-1, 0, 1];
      const lane = lanes[Math.floor(Math.random() * lanes.length)];
      const roll = Math.random();
      let type: EntityType = "coin";
      if (roll > 0.72) type = "branch";
      else if (roll > 0.48) type = "log";
      else if (roll > 0.29) type = "barrier";
      let object: THREE.Object3D;
      if (type === "coin") object = createCoin();
      else if (type === "barrier") object = createBarrier();
      else if (type === "log") object = createLog();
      else object = createBranch();
      object.position.set(laneX(lane), type === "coin" ? 1.15 : 0, -84);
      scene.add(object);
      entitiesRef.current.push({ lane, z: -84, type, object });
    };

    const resize = () => {
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
      camera.aspect = canvas.clientWidth / canvas.clientHeight;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize);

    let frame = 0;
    let lastTime = performance.now();
    const animate = (time: number) => {
      const dt = Math.min((time - lastTime) / 1000, 0.035);
      lastTime = time;
      if (runningRef.current) {
        distanceRef.current += speedRef.current * dt * 11;
        speedRef.current = Math.min(17, 9 + distanceRef.current / 180);
        spawnRef.current -= dt;
        if (spawnRef.current <= 0) {
          spawnEntity();
          spawnRef.current = Math.max(0.45, 1.05 - distanceRef.current / 1200);
        }
        if (jumpVelocityRef.current !== 0 || jumpRef.current > 0) {
          jumpVelocityRef.current -= 20 * dt;
          jumpRef.current += jumpVelocityRef.current * dt;
          if (jumpRef.current <= 0) {
            jumpRef.current = 0;
            jumpVelocityRef.current = 0;
          }
        }
        if (slideRef.current > 0) slideRef.current -= dt;

        const targetLaneX = laneX(laneRef.current);
        runner.position.x += (targetLaneX - runner.position.x) * Math.min(1, dt * 10);
        runner.position.y = jumpRef.current;
        runner.rotation.z = -(targetLaneX - runner.position.x) * 0.08;
        const cycle = time * 0.012;
        leftArm.rotation.x = Math.sin(cycle) * 0.75;
        rightArm.rotation.x = -Math.sin(cycle) * 0.75;
        leftLeg.rotation.x = -Math.sin(cycle) * 0.55;
        rightLeg.rotation.x = Math.sin(cycle) * 0.55;
        if (slideRef.current > 0) runner.rotation.x = -1.05;
        else runner.rotation.x += (0 - runner.rotation.x) * Math.min(1, dt * 12);

        entitiesRef.current.forEach((entity) => {
          entity.z += speedRef.current * dt;
          entity.object.position.z = entity.z;
          if (entity.type === "coin") {
            entity.object.rotation.y += dt * 5;
            entity.object.position.y = 1.15 + Math.sin(time * 0.005 + entity.z) * 0.12;
          }
          if (!entity.collected && entity.z > 3.9 && entity.z < 6.4 && entity.lane === laneRef.current) {
            if (entity.type === "coin") {
              entity.collected = true;
              coinsRef.current += 1;
              scene.remove(entity.object);
            } else if (entity.type === "barrier" && jumpRef.current < 0.78) endRun();
            else if (entity.type === "log" && jumpRef.current < 0.65) endRun();
            else if (entity.type === "branch" && slideRef.current <= 0) endRun();
          }
        });
        entitiesRef.current = entitiesRef.current.filter((entity) => {
          if (entity.z > 11 || entity.collected) {
            if (!entity.collected) scene.remove(entity.object);
            return false;
          }
          return true;
        });
        scenery.forEach((object) => {
          object.position.z += speedRef.current * dt;
          if (object.position.z > 12) object.position.z -= 154;
        });
        setStats((old) => {
          const score = Math.floor(distanceRef.current);
          if (old.score === score && old.coins === coinsRef.current) return old;
          return { ...old, score, coins: coinsRef.current, speed: speedRef.current / 9 };
        });
      }
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      renderer.dispose();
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
              <p className="intro">Race through a lost 3D jungle, dodge ancient ruins, and collect every coin.</p>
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
