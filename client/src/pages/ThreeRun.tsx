import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import * as THREE from "three";
import type { RunnerGameState } from "../hooks/useBattleSocket";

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

interface Props {
  onExit?: () => void;
  multiplayer?: {
    state: RunnerGameState | null;
    playerId: string;
    opponentDisconnected: boolean;
    onProgress: (distance: number, finished?: boolean) => void;
    onExit: () => void;
  };
}

export default function ThreeRun({ multiplayer, onExit }: Props) {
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
  const lastProgressSentRef = useRef(0);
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
    if (multiplayer) multiplayer.onProgress(finalScore, true);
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
    lastProgressSentRef.current = 0;
    runningRef.current = true;
    setPaused(false);
    setRunning(true);
    setStats((old) => ({ ...old, score: 0, coins: 0, speed: 1 }));
  };

  useEffect(() => {
    if (multiplayer?.state?.status !== "ended") return;
    runningRef.current = false;
    setRunning(false);
    const player = multiplayer.state.players[multiplayer.playerId];
    if (player) {
      setStats((old) => ({ ...old, score: player.distance }));
    }
  }, [multiplayer?.playerId, multiplayer?.state]);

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
    camera.position.set(0, 4.8, 12);
    camera.lookAt(0, 1.25, 0);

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
    const makeFabric = (color: string) => {
      const textureCanvas = document.createElement("canvas");
      textureCanvas.width = 96;
      textureCanvas.height = 96;
      const textureContext = textureCanvas.getContext("2d");
      if (textureContext) {
        textureContext.fillStyle = color;
        textureContext.fillRect(0, 0, 96, 96);
        for (let i = 0; i < 720; i++) {
          const light = Math.random() > 0.5;
          textureContext.fillStyle = light ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.045)";
          textureContext.fillRect(Math.random() * 96, Math.random() * 96, 1, 2);
        }
      }
      const map = new THREE.CanvasTexture(textureCanvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(2, 2);
      return new THREE.MeshStandardMaterial({ map, color: "#ffffff", roughness: 0.96 });
    };

    const skin = new THREE.MeshStandardMaterial({ color: "#855943", roughness: 0.78 });
    const shirt = makeFabric("#73745a");
    const pants = makeFabric("#4d4a3e");
    const boots = new THREE.MeshStandardMaterial({ color: "#49372b", roughness: 0.88 });
    const hat = makeFabric("#5f5545");
    const scarf = makeFabric("#6f5c4d");
    const leather = new THREE.MeshStandardMaterial({ color: "#54402c", roughness: 0.93 });
    const packFabric = makeFabric("#77704f");
    const trim = new THREE.MeshStandardMaterial({ color: "#b19a68", roughness: 0.8 });

    const torsoProfile = [
      new THREE.Vector2(0, 0.9),
      new THREE.Vector2(0.28, 0.92),
      new THREE.Vector2(0.31, 1.08),
      new THREE.Vector2(0.29, 1.34),
      new THREE.Vector2(0.36, 1.62),
      new THREE.Vector2(0.42, 1.86),
      new THREE.Vector2(0.31, 2.02),
      new THREE.Vector2(0, 2.04),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 24), shirt);
    torso.castShadow = true;
    torso.receiveShadow = true;
    runner.add(torso);

    const vest = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.55, 4, 10), leather);
    vest.position.set(0, 1.48, -0.3);
    vest.scale.set(1.3, 0.85, 0.34);
    vest.castShadow = true;
    runner.add(vest);
    const vestSeam = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.8, 0.018), trim);
    vestSeam.position.set(0, 1.53, -0.414);
    runner.add(vestSeam);

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.22, 12),
      skin,
    );
    neck.position.y = 2.08;
    neck.castShadow = true;
    runner.add(neck);

    const scarfMesh = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 8, 20), scarf);
    scarfMesh.position.y = 2.08;
    scarfMesh.rotation.x = Math.PI / 2;
    scarfMesh.castShadow = true;
    runner.add(scarfMesh);

    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.025), scarf);
    scarfTail.position.set(0.22, 1.82, 0.39);
    scarfTail.rotation.z = -0.14;
    scarfTail.castShadow = true;
    runner.add(scarfTail);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.245, 24, 20), skin);
    head.position.y = 2.45;
    head.scale.set(0.84, 1.16, 0.9);
    head.castShadow = true;
    runner.add(head);

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), skin);
      ear.position.set(side * 0.22, 2.42, 0);
      ear.scale.set(0.55, 1, 0.7);
      ear.castShadow = true;
      runner.add(ear);
    });

    [-0.075, 0.075].forEach((x) => {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.015, 8, 6),
        new THREE.MeshStandardMaterial({ color: "#24180f", roughness: 0.7 }),
      );
      eye.position.set(x, 2.47, -0.212);
      runner.add(eye);
    });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.065, 10), skin);
    nose.position.set(0, 2.41, -0.24);
    nose.rotation.x = -Math.PI / 2;
    runner.add(nose);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: "#30251e", roughness: 0.94 }),
    );
    hair.position.y = 2.58;
    hair.castShadow = true;
    runner.add(hair);

    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.255, 0.17, 24), hat);
    hatCrown.position.y = 2.68;
    hatCrown.castShadow = true;
    runner.add(hatCrown);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.03, 28), hat);
    hatBrim.position.y = 2.6;
    hatBrim.scale.z = 0.9;
    hatBrim.castShadow = true;
    runner.add(hatBrim);
    const hatBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.257, 0.257, 0.045, 24),
      leather,
    );
    hatBand.position.y = 2.66;
    runner.add(hatBand);
    const hatStitch = new THREE.Mesh(
      new THREE.TorusGeometry(0.358, 0.005, 5, 28),
      trim,
    );
    hatStitch.position.y = 2.605;
    hatStitch.rotation.x = Math.PI / 2;
    runner.add(hatStitch);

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

    const backpack = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.45, 5, 12), packFabric);
    backpack.position.set(0, 1.48, 0.34);
    backpack.scale.set(1, 1, 0.68);
    backpack.castShadow = true;
    runner.add(backpack);
    const packTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.105, 0.56, 18),
      packFabric,
    );
    packTop.rotation.z = Math.PI / 2;
    packTop.position.set(0, 1.94, 0.36);
    packTop.castShadow = true;
    runner.add(packTop);
    [-0.21, 0.21].forEach((x) => {
      const strap = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.75, 4, 8), leather);
      strap.position.set(x, 1.5, 0.07);
      strap.castShadow = true;
      runner.add(strap);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.12, 0.035), trim);
      buckle.position.set(x, 1.42, -0.005);
      runner.add(buckle);
    });
    const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 0.07), leather);
    packPocket.position.set(0, 1.26, 0.57);
    packPocket.castShadow = true;
    runner.add(packPocket);
    const pocketFlap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.09, 0.025), trim);
    pocketFlap.position.set(0, 1.43, 0.615);
    runner.add(pocketFlap);

    const makeArm = (side: number) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.43, 1.82, 0);
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.34, 5, 12), shirt);
      sleeve.position.y = -0.2;
      sleeve.castShadow = true;
      arm.add(sleeve);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), shirt);
      elbow.position.y = -0.43;
      elbow.castShadow = true;
      arm.add(elbow);
      const forearm = new THREE.Group();
      forearm.position.set(side * 0.025, -0.43, 0);
      const forearmSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.3, 5, 12), shirt);
      forearmSleeve.position.y = -0.16;
      forearmSleeve.castShadow = true;
      forearm.add(forearmSleeve);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.07, 12), leather);
      cuff.position.y = -0.34;
      forearm.add(cuff);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), skin);
      hand.position.y = -0.43;
      hand.castShadow = true;
      forearm.add(hand);
      const glove = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.082, 0.06, 4, 8),
        leather,
      );
      glove.position.y = -0.45;
      glove.castShadow = true;
      forearm.add(glove);
      arm.add(forearm);
      return arm;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    runner.add(leftArm, rightArm);

    const makeLeg = (side: number) => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.22, 1.05, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.52, 5, 10), pants);
      upper.position.y = -0.32;
      upper.castShadow = true;
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.42, 5, 10), pants);
      lower.position.set(0, -0.72, 0.025);
      lower.castShadow = true;
      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.27, 5, 10), boots);
      boot.rotation.x = Math.PI / 2;
      boot.position.set(0, -1.02, -0.08);
      boot.scale.set(1, 0.9, 0.7);
      boot.castShadow = true;
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), boots);
      toe.position.set(0, -1.06, -0.24);
      toe.scale.set(1, 0.55, 1.25);
      toe.castShadow = true;
      leg.add(upper, lower, boot, toe);
      const kneeWrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.17, 0.085, 14),
        trim,
      );
      kneeWrap.position.y = -0.31;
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
        if (multiplayer) {
          const currentScore = Math.floor(distanceRef.current);
          if (currentScore - lastProgressSentRef.current >= 50) {
            multiplayer.onProgress(currentScore);
            lastProgressSentRef.current = currentScore;
          }
          if (currentScore >= (multiplayer.state?.target_distance ?? 1000)) endRun();
        }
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
        leftArm.rotation.x = Math.sin(cycle) * 0.42;
        rightArm.rotation.x = -Math.sin(cycle) * 0.42;
        leftLeg.rotation.x = -Math.sin(cycle) * 0.38;
        rightLeg.rotation.x = Math.sin(cycle) * 0.38;
        runner.position.y = jumpRef.current + Math.abs(Math.sin(cycle)) * 0.035;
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
  const multiplayerOpponent = multiplayer?.state
    ? Object.values(multiplayer.state.players).find((player) => player.id !== multiplayer.playerId)
    : null;

  return (
    <main className="run-shell" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
      <canvas ref={canvasRef} className="run-canvas" />
      {onExit && (
        <button className="run-menu-button" onClick={onExit}>
          ← MENU
        </button>
      )}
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
      {multiplayer && (
        <div className="race-opponent-hud">
          <strong>{multiplayerOpponent?.name || "Opponent"}</strong>
          <span>{multiplayerOpponent?.distance ?? 0}m / 1,000m</span>
        </div>
      )}
      {multiplayer?.opponentDisconnected && (
        <div className="race-disconnect-notice">Your opponent disconnected.</div>
      )}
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
              <p className="eyebrow">{multiplayer ? "RACE COMPLETE" : "RUN COMPLETE"}</p>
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
          <button className="primary-button" onClick={multiplayer && stats.score > 0 ? multiplayer.onExit : startRun}>
            {stats.score > 0 ? (multiplayer ? "Return to menu" : "Run again") : "Start run"} <span>→</span>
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
