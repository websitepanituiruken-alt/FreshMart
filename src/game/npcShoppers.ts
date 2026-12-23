import * as THREE from 'three';
import { buildShoppingCartMesh } from './characterAndCart';
import { BACK_CONCOURSE_Z, FRONT_CONCOURSE_Z } from './layout';
import { createWireGridTexture } from './textures';

interface NpcWaypoint {
  x: number;
  z: number;
  pause?: number;
}

interface NpcShopper {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Object3D[];
  waypoints: NpcWaypoint[];
  targetIdx: number;
  pauseTimer: number;
  speed: number;
  walkPhase: number;
  wheelSpin: number;
  heading: number;
}

export interface NpcSystem {
  group: THREE.Group;
  update: (dt: number) => void;
  dispose: () => void;
}

const NPC_STYLES = [
  { jacket: 0x3b4d63, pants: 0x2b2d30, skin: 0xd9a886, hair: 0x2b211a },
  { jacket: 0x7c4f3d, pants: 0x2f3b46, skin: 0xb7805e, hair: 0x1e1a18 },
  { jacket: 0x4b5c4d, pants: 0x333338, skin: 0xe6be9e, hair: 0x5c3e26 },
  { jacket: 0x5a4654, pants: 0x242a32, skin: 0xc99672, hair: 0x231d19 },
  { jacket: 0x364f59, pants: 0x38342e, skin: 0x8f6246, hair: 0x181512 },
  { jacket: 0x847359, pants: 0x222933, skin: 0xe0b695, hair: 0x3c2c20 },
];

const NPC_ROUTES: NpcWaypoint[][] = [
  // Shopper 1: Aisle 1 (Produce) <-> Front Concourse <-> Aisle 3 (Bakery)
  [
    { x: -18, z: 3.0, pause: 2.2 },
    { x: -18, z: -6.2, pause: 2.8 },
    { x: -18, z: BACK_CONCOURSE_Z + 0.5 },
    { x: -10, z: BACK_CONCOURSE_Z + 0.5 },
    { x: -10, z: -2.0, pause: 2.4 },
    { x: -10, z: FRONT_CONCOURSE_Z - 0.3 },
    { x: -18, z: FRONT_CONCOURSE_Z - 0.3 },
  ],
  // Shopper 2: Aisle 2 (Dairy) <-> Aisle 4 (Snacks)
  [
    { x: -14, z: -4.0, pause: 2.6 },
    { x: -14, z: FRONT_CONCOURSE_Z + 0.3 },
    { x: -6, z: FRONT_CONCOURSE_Z + 0.3 },
    { x: -6, z: 1.5, pause: 2.0 },
    { x: -6, z: -7.5, pause: 2.5 },
    { x: -6, z: BACK_CONCOURSE_Z - 0.2 },
    { x: -14, z: BACK_CONCOURSE_Z - 0.2 },
  ],
  // Shopper 3: Aisle 5 (Beverages) <-> Aisle 6 (Frozen)
  [
    { x: -2, z: 2.2, pause: 1.8 },
    { x: -2, z: -6.8, pause: 2.6 },
    { x: -2, z: BACK_CONCOURSE_Z + 0.4 },
    { x: 2, z: BACK_CONCOURSE_Z + 0.4 },
    { x: 2, z: -3.2, pause: 3.0 },
    { x: 2, z: FRONT_CONCOURSE_Z - 0.2 },
    { x: -2, z: FRONT_CONCOURSE_Z - 0.2 },
  ],
  // Shopper 4: Aisle 7 (Personal Care) <-> Aisle 8 (Household)
  [
    { x: 6, z: -5.4, pause: 2.4 },
    { x: 6, z: FRONT_CONCOURSE_Z + 0.2 },
    { x: 10, z: FRONT_CONCOURSE_Z + 0.2 },
    { x: 10, z: -1.5, pause: 2.5 },
    { x: 10, z: BACK_CONCOURSE_Z + 0.2 },
    { x: 6, z: BACK_CONCOURSE_Z + 0.2 },
  ],
  // Shopper 5: Aisle 9 (Electronics) <-> Aisle 10 (Grains)
  [
    { x: 14, z: 0.5, pause: 3.2 },
    { x: 14, z: -7.2, pause: 2.0 },
    { x: 14, z: BACK_CONCOURSE_Z - 0.1 },
    { x: 18, z: BACK_CONCOURSE_Z - 0.1 },
    { x: 18, z: -2.5, pause: 2.6 },
    { x: 18, z: FRONT_CONCOURSE_Z + 0.4 },
    { x: 14, z: FRONT_CONCOURSE_Z + 0.4 },
  ],
  // Shopper 6: Gentle concourse browser crossing front promenade
  [
    { x: -16, z: 8.6, pause: 1.5 },
    { x: -4, z: 8.6, pause: 2.0 },
    { x: 8, z: 8.6, pause: 1.8 },
    { x: 15, z: 8.6, pause: 2.2 },
    { x: 4, z: 8.2 },
    { x: -12, z: 8.2 },
  ],
];

function createSoftShadowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(15,23,28,0.34)');
  grad.addColorStop(1, 'rgba(15,23,28,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

export function buildNpcShoppers(anisotropy: number): NpcSystem {
  const group = new THREE.Group();
  const wireTex = createWireGridTexture(anisotropy);
  const shadowTex = createSoftShadowTex();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.6,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 });

  const npcs: NpcShopper[] = [];

  NPC_ROUTES.forEach((waypoints, idx) => {
    const style = NPC_STYLES[idx % NPC_STYLES.length];
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const skinMat = new THREE.MeshStandardMaterial({ color: style.skin, roughness: 0.66 });
    const hairMat = new THREE.MeshStandardMaterial({ color: style.hair, roughness: 0.82 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: style.jacket, roughness: 0.84 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: style.pants, roughness: 0.9 });

    // Contact shadow
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.85), shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(0, 0.012, 0.45);
    root.add(sh);

    // Torso, hips, head, hair
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.19), pantsMat);
    hips.position.y = 0.87;
    body.add(hips);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.47, 0.21), jacketMat);
    torso.position.y = 1.17;
    torso.castShadow = true;
    body.add(torso);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.08, 8), skinMat);
    neck.position.y = 1.43;
    body.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), skinMat);
    head.position.y = 1.59;
    head.scale.set(0.92, 1.05, 0.98);
    head.castShadow = true;
    body.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat,
    );
    hair.position.set(0, 1.6, -0.01);
    hair.rotation.x = -0.15;
    body.add(hair);

    // Arms resting on cart handle
    const armGeo = new THREE.CylinderGeometry(0.042, 0.036, 0.5, 8);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(armGeo, jacketMat);
      arm.position.set(s * 0.21, 1.19, 0.22);
      arm.rotation.x = -1.16;
      body.add(arm);
    }

    // Articulated Legs
    const legGeo = new THREE.CylinderGeometry(0.06, 0.046, 0.78, 8);
    const makeLeg = (s: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.09, 0.84, 0);
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.position.y = -0.39;
      leg.castShadow = true;
      pivot.add(leg);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.065, 0.19), shoeMat);
      shoe.position.set(0, -0.8, 0.04);
      pivot.add(shoe);
      body.add(pivot);
      return pivot;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    // Attached shopping cart
    const cartBuilt = buildShoppingCartMesh(wireTex);
    cartBuilt.group.position.set(0, 0, 0.82);
    cartBuilt.group.scale.setScalar(0.92);
    root.add(cartBuilt.group);

    // Start NPC neatly along their route
    const start = waypoints[0];
    const next = waypoints[1];
    const initHeading = Math.atan2(next.x - start.x, next.z - start.z);
    root.position.set(start.x, 0, start.z);
    root.rotation.y = initHeading;
    group.add(root);

    npcs.push({
      root,
      leftLeg,
      rightLeg,
      body,
      wheels: cartBuilt.wheels,
      waypoints,
      targetIdx: 1,
      pauseTimer: idx * 0.45,
      speed: 1.35 + (idx % 3) * 0.22,
      walkPhase: idx * 1.4,
      wheelSpin: 0,
      heading: initHeading,
    });
  });

  const update = (dt: number) => {
    for (const npc of npcs) {
      if (npc.pauseTimer > 0) {
        npc.pauseTimer -= dt;
        npc.leftLeg.rotation.x = THREE.MathUtils.damp(npc.leftLeg.rotation.x, 0, 8, dt);
        npc.rightLeg.rotation.x = THREE.MathUtils.damp(npc.rightLeg.rotation.x, 0, 8, dt);
        npc.body.position.y = THREE.MathUtils.damp(npc.body.position.y, 0, 8, dt);
        continue;
      }

      const wp = npc.waypoints[npc.targetIdx];
      const dx = wp.x - npc.root.position.x;
      const dz = wp.z - npc.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.28) {
        npc.pauseTimer = wp.pause ?? 0.25;
        npc.targetIdx = (npc.targetIdx + 1) % npc.waypoints.length;
        continue;
      }

      const desiredHeading = Math.atan2(dx, dz);
      // Shortest angular delta
      let diff = desiredHeading - npc.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      npc.heading += diff * Math.min(1, dt * 4.5);

      const moveDist = Math.min(dist, npc.speed * dt);
      npc.root.position.x += Math.sin(npc.heading) * moveDist;
      npc.root.position.z += Math.cos(npc.heading) * moveDist;
      npc.root.rotation.y = npc.heading;

      npc.walkPhase += dt * (npc.speed * 3.6);
      const stride = Math.sin(npc.walkPhase) * 0.36;
      npc.leftLeg.rotation.x = stride;
      npc.rightLeg.rotation.x = -stride;
      npc.body.position.y = Math.abs(Math.sin(npc.walkPhase)) * 0.02;

      npc.wheelSpin += moveDist / 0.062;
      for (const w of npc.wheels) {
        w.rotation.x = npc.wheelSpin;
      }
    }
  };

  const dispose = () => {
    wireTex.dispose();
    shadowTex.dispose();
    shadowMat.dispose();
    shoeMat.dispose();
  };

  return { group, update, dispose };
}
