import * as THREE from 'three';
import type { CartItem, ProductDefinition } from '../types/store';
import { PRODUCT_MAP } from '../data/catalog';
import { createWireGridTexture } from './textures';
import { ProductMeshFactory } from './productMeshes';

export interface ShopperRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  leftShinPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  rightShinPivot: THREE.Group;
  cartGroup: THREE.Group;
  cartWheels: THREE.Object3D[];
  basketItemsGroup: THREE.Group;
  rightHandAnchor: THREE.Object3D;
  wireTexture: THREE.CanvasTexture;
  contactShadow: THREE.Mesh;
  updateAnimation: (params: {
    dt: number;
    time: number;
    speed: number;
    turnRate: number;
    pickingPhase: number; // 0 = idle/pushing, 0..1 = reach -> grab -> place in cart
    pickSide: number; // -1 = left shelf, +1 = right shelf
    wheelSpin: number;
  }) => void;
  syncBasketItems: (items: CartItem[], productFactory: ProductMeshFactory) => void;
  dispose: () => void;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 23, 28, 0.42)');
  grad.addColorStop(0.55, 'rgba(15, 23, 28, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a reusable realistic supermarket shopping cart (metal frame, perforated wire basket,
 * ergonomic handle, corner bumpers, bottom rack, child seat, 4 swivel caster wheels).
 * Oriented facing +Z (handle at -Z, nose at +Z) so attaching ahead of shopper works seamlessly.
 */
export function buildShoppingCartMesh(wireTex: THREE.CanvasTexture): {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  basketItemsGroup: THREE.Group;
} {
  const cart = new THREE.Group();
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d7de,
    roughness: 0.22,
    metalness: 0.92,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x1a4d3e,
    roughness: 0.44,
    metalness: 0.08,
  });
  const bumperMat = new THREE.MeshStandardMaterial({
    color: 0x263238,
    roughness: 0.72,
    metalness: 0.05,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e2428,
    roughness: 0.85,
    metalness: 0.05,
  });
  const wireMat = new THREE.MeshStandardMaterial({
    map: wireTex,
    alphaMap: null,
    transparent: true,
    alphaTest: 0.2,
    side: THREE.DoubleSide,
    roughness: 0.3,
    metalness: 0.82,
    color: 0xd8dee6,
  });

  // Lower base chassis tubular rails (y = 0.14)
  const railGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.78, 10);
  railGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.24, 0.24]) {
    const rail = new THREE.Mesh(railGeo, chromeMat);
    rail.position.set(sx, 0.16, 0.06);
    rail.castShadow = true;
    cart.add(rail);
  }
  const bottomTray = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.68), wireMat);
  bottomTray.position.set(0, 0.17, 0.08);
  cart.add(bottomTray);

  // Rear angled push uprights connecting base to handle
  const postGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.84, 10);
  for (const sx of [-0.24, 0.24]) {
    const post = new THREE.Mesh(postGeo, chromeMat);
    post.position.set(sx, 0.56, -0.34);
    post.rotation.x = -0.14;
    post.castShadow = true;
    cart.add(post);
  }

  // Front support struts under basket nose
  const frontPostGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.36, 10);
  for (const sx of [-0.22, 0.22]) {
    const fp = new THREE.Mesh(frontPostGeo, chromeMat);
    fp.position.set(sx, 0.33, 0.38);
    fp.rotation.x = 0.12;
    cart.add(fp);
  }

  // Main wire basket (bottom y=0.50, top y=0.90, length ~0.72, width ~0.52)
  const basketFloor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.016, 0.68), wireMat);
  basketFloor.position.set(0, 0.49, 0.08);
  cart.add(basketFloor);

  // Side wire panels (slightly angled out)
  const sideGeo = new THREE.PlaneGeometry(0.72, 0.41);
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(sideGeo, wireMat);
    panel.position.set(side * 0.255, 0.7, 0.08);
    panel.rotation.y = Math.PI / 2;
    panel.rotation.z = side * 0.08;
    cart.add(panel);
  }

  // Front & back wire panels
  const fbGeo = new THREE.PlaneGeometry(0.51, 0.41);
  const frontPanel = new THREE.Mesh(fbGeo, wireMat);
  frontPanel.position.set(0, 0.7, 0.44);
  frontPanel.rotation.x = 0.12;
  cart.add(frontPanel);

  const backPanel = new THREE.Mesh(fbGeo, wireMat);
  backPanel.position.set(0, 0.7, -0.27);
  backPanel.rotation.x = -0.06;
  cart.add(backPanel);

  // Top chrome rim around basket opening
  const rimLongGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.76, 10);
  rimLongGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.27, 0.27]) {
    const rim = new THREE.Mesh(rimLongGeo, chromeMat);
    rim.position.set(sx, 0.905, 0.085);
    cart.add(rim);
  }
  const rimFront = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.56, 10),
    chromeMat,
  );
  rimFront.rotation.z = Math.PI / 2;
  rimFront.position.set(0, 0.905, 0.46);
  cart.add(rimFront);

  // Corner bumper guards
  const bumperGeo = new THREE.BoxGeometry(0.055, 0.055, 0.07);
  for (const sx of [-0.265, 0.265]) {
    const b = new THREE.Mesh(bumperGeo, bumperMat);
    b.position.set(sx, 0.905, 0.46);
    cart.add(b);
  }

  // Folding child seat flap (green trim)
  const seatFlap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.16), handleMat);
  seatFlap.position.set(0, 0.76, -0.18);
  seatFlap.rotation.x = 0.25;
  cart.add(seatFlap);

  // Ergonomic push handle bar (positioned right at shopper's hands!)
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.54, 14),
    handleMat,
  );
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 0.975, -0.395);
  handle.castShadow = true;
  cart.add(handle);

  // End caps on handle
  for (const sx of [-0.275, 0.275]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 8), bumperMat);
    cap.position.set(sx, 0.975, -0.395);
    cart.add(cap);
  }

  // 4 swivel caster wheels flush at ground y = 0
  const wheelRadius = 0.062;
  const wheelCoords = [
    [-0.24, -0.25],
    [0.24, -0.25],
    [-0.24, 0.36],
    [0.24, 0.36],
  ];
  const wheels: THREE.Object3D[] = [];
  const forkGeo = new THREE.BoxGeometry(0.028, 0.095, 0.04);
  const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.03, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.034, 10);
  hubGeo.rotateZ(Math.PI / 2);

  for (const [wx, wz] of wheelCoords) {
    const fork = new THREE.Mesh(forkGeo, chromeMat);
    fork.position.set(wx, wheelRadius + 0.045, wz);
    cart.add(fork);

    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wheelRadius, wz);
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    wGroup.add(tire, hub);
    cart.add(wGroup);
    wheels.push(wGroup);
  }

  const basketItemsGroup = new THREE.Group();
  basketItemsGroup.position.set(0, 0.505, 0.08);
  cart.add(basketItemsGroup);

  return { group: cart, wheels, basketItemsGroup };
}

/**
 * Builds an articulated, realistic human customer pushing the shopping cart.
 * Local forward direction is +Z (cart sits in front at +Z = 0.95m).
 */
export function buildShopperRig(anisotropy: number): ShopperRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Calibrated natural human palette (varied roughness/metalness)
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b494, roughness: 0.62, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x2b221e, roughness: 0.78, metalness: 0.04 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x2d4a43, roughness: 0.82, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf1f3f0, roughness: 0.78, metalness: 0.0 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x29323d, roughness: 0.88, metalness: 0.0 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xd9dce0, roughness: 0.55, metalness: 0.06 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.9, metalness: 0.0 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.25, metalness: 0.1 });

  // Soft contact shadow directly under shopper + cart
  const shadowTex = createContactShadowTexture();
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 2.05),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.012, 0.52);
  root.add(contactShadow);

  // Pelvis / Hips (y = 0.88)
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.2), pantsMat);
  hips.position.y = 0.88;
  hips.castShadow = true;
  bodyGroup.add(hips);

  // Belt accent
  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(0.33, 0.036, 0.21),
    new THREE.MeshStandardMaterial({ color: 0x3b2a1d, roughness: 0.48, metalness: 0.15 }),
  );
  belt.position.y = 0.945;
  bodyGroup.add(belt);

  // Torso (layered overshirt jacket + inner white tee)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.22), jacketMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Front shirt placket strip
  const shirtStrip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.45, 0.03), shirtMat);
  shirtStrip.position.set(0, 1.185, 0.105);
  bodyGroup.add(shirtStrip);

  // Jacket collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 16), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.425, 0);
  bodyGroup.add(collar);

  // Neck + Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.45, 0);
  bodyGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.09, 12), skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), skinMat);
  head.position.y = 0.165;
  head.scale.set(0.92, 1.05, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  // Sculpted hair cap + side volume
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.121, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairTop.position.set(0, 0.175, -0.012);
  hairTop.scale.set(0.94, 1.04, 1.02);
  hairTop.rotation.x = -0.15;
  headGroup.add(hairTop);

  // Hair back fullness
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.12, 0.09), hairMat);
  hairBack.position.set(0, 0.16, -0.08);
  headGroup.add(hairBack);

  // Ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), skinMat);
    ear.position.set(s * 0.106, 0.16, 0);
    ear.scale.set(0.55, 1, 0.85);
    headGroup.add(ear);
  }

  // Subtle nose & eyes
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.036, 0.026), skinMat);
  nose.position.set(0, 0.158, 0.112);
  headGroup.add(nose);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), eyeMat);
    eye.position.set(s * 0.038, 0.178, 0.102);
    headGroup.add(eye);
  }

  // Articulated Arms (upper arm + elbow pivot + forearm + hand)
  const buildArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.22, 1.38, 0);
    bodyGroup.add(armPivot);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), jacketMat);
    armPivot.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.28, 10), jacketMat);
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.y = -0.27;
    armPivot.add(forearmPivot);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), jacketMat);
    forearmPivot.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.033, 0.26, 10), jacketMat);
    forearm.position.y = -0.13;
    forearm.castShadow = true;
    forearmPivot.add(forearm);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.032, 10), shirtMat);
    cuff.position.y = -0.24;
    forearmPivot.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), skinMat);
    hand.position.y = -0.275;
    hand.scale.set(0.85, 1.1, 0.9);
    forearmPivot.add(hand);

    const handAnchor = new THREE.Object3D();
    handAnchor.position.set(0, -0.31, 0.03);
    forearmPivot.add(handAnchor);

    return { armPivot, forearmPivot, handAnchor };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Articulated Legs (thigh + knee + shin + sneaker)
  const buildLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.095, 0.85, 0);
    bodyGroup.add(legPivot);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.41, 10), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.4;
    legPivot.add(shinPivot);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.044, 0.39, 10), pantsMat);
    shin.position.y = -0.195;
    shin.castShadow = true;
    shinPivot.add(shin);

    // Sneaker (flat sole flush at bottom!)
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.065, 0.21), shoeMat);
    shoeUpper.position.set(0, -0.41, 0.048);
    shoeUpper.castShadow = true;
    shinPivot.add(shoeUpper);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.022, 0.222), soleMat);
    sole.position.set(0, -0.44, 0.048);
    shinPivot.add(sole);

    return { legPivot, shinPivot };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Build attached shopping cart right ahead of the shopper so hands rest cleanly on handle
  const wireTexture = createWireGridTexture(anisotropy);
  const cartBuilt = buildShoppingCartMesh(wireTexture);
  cartBuilt.group.position.set(0, 0, 0.88);
  root.add(cartBuilt.group);

  // Default arm pose gripping shopping cart handle bar
  const baseShoulderX = -0.92;
  const baseElbowX = -0.48;
  leftArm.armPivot.rotation.set(baseShoulderX, 0, 0.08);
  leftArm.forearmPivot.rotation.x = baseElbowX;
  rightArm.armPivot.rotation.set(baseShoulderX, 0, -0.08);
  rightArm.forearmPivot.rotation.x = baseElbowX;

  let walkCycle = 0;

  const updateAnimation: ShopperRig['updateAnimation'] = ({
    dt,
    time,
    speed,
    turnRate,
    pickingPhase,
    pickSide,
    wheelSpin,
  }) => {
    const absSpeed = Math.abs(speed);
    const moveBlend = THREE.MathUtils.clamp(absSpeed / 2.6, 0, 1);
    const dirSign = speed >= -0.05 ? 1 : -1;

    walkCycle += dt * (2.6 + absSpeed * 2.45) * moveBlend * dirSign;

    const stride = Math.sin(walkCycle) * 0.42 * moveBlend;
    const oppStride = -stride;

    // Legs
    leftLeg.legPivot.rotation.x = stride;
    rightLeg.legPivot.rotation.x = oppStride;
    leftLeg.shinPivot.rotation.x = Math.max(0, -Math.sin(walkCycle - 0.6)) * 0.55 * moveBlend;
    rightLeg.shinPivot.rotation.x = Math.max(0, Math.sin(walkCycle - 0.6)) * 0.55 * moveBlend;

    // Subtle body bob & breathing
    const bob = Math.abs(Math.sin(walkCycle)) * 0.025 * moveBlend;
    const breath = Math.sin(time * 2.1) * 0.006 * (1 - moveBlend);
    bodyGroup.position.y = bob + breath;

    // Slight forward lean while pushing cart + turn sway
    bodyGroup.rotation.x = THREE.MathUtils.damp(
      bodyGroup.rotation.x,
      0.065 * moveBlend * dirSign,
      8,
      dt,
    );
    bodyGroup.rotation.z = THREE.MathUtils.damp(
      bodyGroup.rotation.z,
      -turnRate * 0.05,
      8,
      dt,
    );

    // Subtle head look toward shelf during pick
    const targetHeadYaw =
      pickingPhase > 0.01 ? pickSide * Math.sin(pickingPhase * Math.PI) * 0.52 : turnRate * 0.14;
    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadYaw, 9, dt);

    // Arms gripping cart vs dynamic reach-grab-place animation!
    const armShake = Math.sin(walkCycle * 2) * 0.018 * moveBlend;

    leftArm.armPivot.rotation.set(baseShoulderX + armShake, 0, 0.08);
    leftArm.forearmPivot.rotation.x = baseElbowX;

    if (pickingPhase > 0.001) {
      // Phase 0..0.42: reach out toward shelf; 0.42..0.72: pull over cart; 0.72..1.0: settle back on handle
      let reach = 0;
      let lift = 0;
      let swingYaw = 0;
      if (pickingPhase < 0.42) {
        const u = pickingPhase / 0.42;
        const s = Math.sin(u * Math.PI * 0.5);
        reach = s;
        lift = s * 0.55;
        swingYaw = pickSide * s * 0.65;
      } else if (pickingPhase < 0.76) {
        const u = (pickingPhase - 0.42) / 0.34;
        const s = 1 - u;
        reach = s * 0.55 + u * 0.25;
        lift = Math.sin(u * Math.PI) * 0.42 + s * 0.55;
        swingYaw = pickSide * s * 0.65;
      } else {
        const u = (pickingPhase - 0.76) / 0.24;
        reach = (1 - u) * 0.25;
        lift = 0;
        swingYaw = 0;
      }

      rightArm.armPivot.rotation.set(
        baseShoulderX - lift * 0.88 - reach * 0.18,
        swingYaw,
        -0.08 + pickSide * reach * 0.28,
      );
      rightArm.forearmPivot.rotation.x = baseElbowX + reach * 0.35;
    } else {
      rightArm.armPivot.rotation.set(baseShoulderX - armShake, 0, -0.08);
      rightArm.forearmPivot.rotation.x = baseElbowX;
    }

    // Spin cart caster wheels smoothly
    for (const w of cartBuilt.wheels) {
      w.rotation.x = wheelSpin;
    }
  };

  // Sync visual 3D product replicas stacked neatly inside the shopping cart basket!
  const syncBasketItems = (items: CartItem[], productFactory: ProductMeshFactory) => {
    while (cartBuilt.basketItemsGroup.children.length > 0) {
      cartBuilt.basketItemsGroup.remove(cartBuilt.basketItemsGroup.children[0]);
    }

    // Place up to 18 visible mini replicas neatly in a 3x3x2 stack inside the wire basket
    const maxVisible = 18;
    let placed = 0;
    const cols = [-0.135, 0, 0.135];
    const rows = [-0.15, 0.03, 0.2];

    for (const item of items) {
      const def: ProductDefinition | undefined = PRODUCT_MAP[item.productId];
      if (!def) continue;
      for (let q = 0; q < item.quantity && placed < maxVisible; q++) {
        const mesh = productFactory.buildProductMesh(def);
        const layer = Math.floor(placed / 9);
        const inLayer = placed % 9;
        const cx = cols[inLayer % 3];
        const cz = rows[Math.floor(inLayer / 3)];
        mesh.scale.setScalar(0.68);
        mesh.position.set(
          cx + ((placed * 17) % 5 - 2) * 0.008,
          layer * 0.165,
          cz + ((placed * 13) % 5 - 2) * 0.008,
        );
        mesh.rotation.y = ((placed * 37) % 10 - 5) * 0.08;
        cartBuilt.basketItemsGroup.add(mesh);
        placed++;
      }
    }
  };

  const dispose = () => {
    wireTexture.dispose();
    shadowTex.dispose();
  };

  return {
    root,
    bodyGroup,
    headGroup,
    leftArmPivot: leftArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightArmPivot: rightArm.armPivot,
    rightForearmPivot: rightArm.forearmPivot,
    leftLegPivot: leftLeg.legPivot,
    leftShinPivot: leftLeg.shinPivot,
    rightLegPivot: rightLeg.legPivot,
    rightShinPivot: rightLeg.shinPivot,
    cartGroup: cartBuilt.group,
    cartWheels: cartBuilt.wheels,
    basketItemsGroup: cartBuilt.basketItemsGroup,
    rightHandAnchor: rightArm.handAnchor,
    wireTexture,
    contactShadow,
    updateAnimation,
    syncBasketItems,
    dispose,
  };
}
