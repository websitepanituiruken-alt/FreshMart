import * as THREE from 'three';
import { AISLES, PRODUCT_MAP } from '../data/catalog';
import {
  buildShelfSlots,
  CHECKOUT_LANES,
  CHECKOUT_LENGTH,
  CHECKOUT_WIDTH,
  GONDOLA_CENTER_Z,
  GONDOLA_DEPTH,
  GONDOLA_LENGTH,
  GONDOLA_Z_MAX,
  GONDOLA_Z_MIN,
  INNER_RACK_XS,
  LEFT_WALL_RACK_X,
  RIGHT_WALL_RACK_X,
  SHELF_LEVELS,
  STORE_BOUNDS,
  WALL_RACK_DEPTH,
  type ShelfSlot,
} from './layout';
import {
  createAisleSignTexture,
  createCeilingTexture,
  createConveyorTexture,
  createEndcapPromoTexture,
  createFrostGlassTexture,
  createMistSpriteTexture,
  createParkingLotTexture,
  createPosScreenTexture,
  createPriceRailTexture,
  createStoreBannerTexture,
  createTerrazzoFloorTextures,
  createWireGridTexture,
  createWoodBumpTexture,
  createWoodSlatTexture,
} from './textures';
import { ProductMeshFactory } from './productMeshes';
import { buildShoppingCartMesh } from './characterAndCart';
import type { AisleDefinition } from '../types/store';

export interface ActiveShelfSlot extends ShelfSlot {
  meshes: THREE.Group[]; // Front-to-back visible stocked instances
  remainingStock: number;
  initialStock: number;
}

export interface SupermarketSceneRefs {
  group: THREE.Group;
  shelfSlots: ActiveShelfSlot[];
  entranceDoorLeft: THREE.Mesh;
  entranceDoorRight: THREE.Mesh;
  exitDoorLeft: THREE.Mesh;
  exitDoorRight: THREE.Mesh;
  aisleSignMaterials: Map<number, { normal: THREE.MeshStandardMaterial; active: THREE.MeshStandardMaterial; meshes: THREE.Mesh[] }>;
  highlightRing: THREE.Mesh;
  navPathGroup: THREE.Group;
  navBeacon: THREE.Group;
  productFactory: ProductMeshFactory;
  updateAtmosphere: (
    dt: number,
    elapsed: number,
    conveyorSpeed: number,
    laserActive: number,
    laserLane?: { x: number; z: number },
  ) => void;
  updateNavHighlight: (aisleId: number | null, route: Array<{ x: number; z: number }>, targetPos: { x: number; z: number } | null) => void;
  updateStockVisual: (productId: string, remaining: number) => void;
  resetAllStock: () => void;
  dispose: () => void;
}

function makePottedPlant(): THREE.Group {
  const g = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: 0xddd7cc, roughness: 0.72, metalness: 0.04 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.95 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.88 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b6e3f, roughness: 0.68 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.48, 16), potMat);
  pot.position.y = 0.24;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 14), soilMat);
  soil.position.y = 0.47;
  g.add(soil);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.92, 10), trunkMat);
  trunk.position.y = 0.88;
  trunk.castShadow = true;
  g.add(trunk);

  const puffs = [
    [0, 1.38, 0, 0.34],
    [-0.18, 1.24, 0.12, 0.24],
    [0.2, 1.28, -0.1, 0.25],
    [0.05, 1.18, 0.22, 0.2],
    [-0.12, 1.44, -0.16, 0.22],
  ];
  for (const [px, py, pz, pr] of puffs) {
    const foliage = new THREE.Mesh(new THREE.SphereGeometry(pr, 10, 8), leafMat);
    foliage.position.set(px, py, pz);
    foliage.castShadow = true;
    g.add(foliage);
  }
  return g;
}

function makeCashierFigure(shirtHex: number): THREE.Group {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdca987, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x2a211d, roughness: 0.8 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.78 });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x1a4d3e, roughness: 0.82 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.82, 0.18), new THREE.MeshStandardMaterial({ color: 0x262e38, roughness: 0.88 }));
  legs.position.y = 0.41;
  g.add(legs);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.2), shirtMat);
  torso.position.y = 1.05;
  torso.castShadow = true;
  g.add(torso);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.03), apronMat);
  apron.position.set(0, 0.94, 0.105);
  g.add(apron);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), skinMat);
  head.position.y = 1.44;
  g.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hair.position.set(0, 1.45, -0.01);
  g.add(hair);

  return g;
}

export function buildSupermarketScene(anisotropy: number, isSoftwareGl: boolean): SupermarketSceneRefs {
  const group = new THREE.Group();
  const productFactory = new ProductMeshFactory(anisotropy);
  const disposableTextures: THREE.Texture[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTextures.push(t);
    return t;
  };

  // --- Shared Architectural Materials ---
  const floorTex = createTerrazzoFloorTextures(anisotropy);
  trackTex(floorTex.map);
  trackTex(floorTex.roughnessMap);
  trackTex(floorTex.bumpMap);

  const ceilingTex = trackTex(createCeilingTexture(anisotropy));
  const woodSlatTex = trackTex(createWoodSlatTexture(anisotropy, '#9E6E42', '#4E3119', 10, 1));
  const woodBumpTex = trackTex(createWoodBumpTexture(anisotropy, 10, 1));
  const woodWarmTex = trackTex(createWoodSlatTexture(anisotropy, '#B07D4F', '#6B4626', 4, 1));
  const woodWarmBumpTex = trackTex(createWoodBumpTexture(anisotropy, 4, 1));
  const conveyorTex = trackTex(createConveyorTexture(anisotropy));
  const wireTex = trackTex(createWireGridTexture(anisotropy));
  const parkingTex = trackTex(createParkingLotTexture(anisotropy));
  const frostTex = trackTex(createFrostGlassTexture(anisotropy));
  const mistTex = trackTex(createMistSpriteTexture());

  const floorW = STORE_BOUNDS.maxX - STORE_BOUNDS.minX; // 45
  const floorD = STORE_BOUNDS.maxZ - STORE_BOUNDS.minZ; // 37
  const centerX = (STORE_BOUNDS.minX + STORE_BOUNDS.maxX) / 2;
  const centerZ = (STORE_BOUNDS.minZ + STORE_BOUNDS.maxZ) / 2;
  const ceilY = STORE_BOUNDS.ceilingY;

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f0eb, roughness: 0.86, metalness: 0.02 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x22292f, roughness: 0.52, metalness: 0.25 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xbec6ce, roughness: 0.28, metalness: 0.86 });
  const woodSlatMat = new THREE.MeshStandardMaterial({
    map: woodSlatTex,
    bumpMap: woodBumpTex,
    bumpScale: 0.045,
    roughness: 0.68,
    metalness: 0.04,
  });
  const woodWarmMat = new THREE.MeshStandardMaterial({
    map: woodWarmTex,
    bumpMap: woodWarmBumpTex,
    bumpScale: 0.035,
    roughness: 0.66,
    metalness: 0.03,
  });
  const greenBrandMat = new THREE.MeshStandardMaterial({ color: 0x1a4d3e, roughness: 0.55, metalness: 0.08 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff2fa,
    transparent: true,
    opacity: isSoftwareGl ? 0.26 : 0.2,
    roughness: 0.08,
    metalness: 0.05,
    depthWrite: false,
  });
  const frostGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f4ff,
    map: frostTex,
    transparent: true,
    opacity: isSoftwareGl ? 0.42 : 0.34,
    roughness: 0.16,
    metalness: 0.06,
    depthWrite: false,
  });

  // --- 1. Floor (Subtle Glossy Polished Terrazzo) ---
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(floorW + 1, floorD + 1),
    new THREE.MeshStandardMaterial({
      map: floorTex.map,
      roughnessMap: floorTex.roughnessMap,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.012,
      roughness: 0.44,
      metalness: 0.14,
      envMapIntensity: 1.18,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(centerX, 0, centerZ);
  floor.receiveShadow = true;
  group.add(floor);

  // Exterior sunlit concrete sidewalk, landscaped verge & detailed parking lot beyond storefront glass
  const sidewalk = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 6.2),
    new THREE.MeshStandardMaterial({ color: 0xd6d3cb, roughness: 0.9, metalness: 0.02 }),
  );
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, -0.02, STORE_BOUNDS.maxZ + 3.1);
  group.add(sidewalk);

  const parkingLot = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 36),
    new THREE.MeshStandardMaterial({ map: parkingTex, roughness: 0.92, metalness: 0.02 }),
  );
  parkingLot.rotation.x = -Math.PI / 2;
  parkingLot.position.set(0, -0.05, STORE_BOUNDS.maxZ + 24.0);
  group.add(parkingLot);

  // Low concrete curb & grassy planter strip along parking lot edge
  const curb = new THREE.Mesh(
    new THREE.BoxGeometry(96, 0.18, 0.45),
    new THREE.MeshStandardMaterial({ color: 0xc2beb6, roughness: 0.92 }),
  );
  curb.position.set(0, 0.04, STORE_BOUNDS.maxZ + 6.2);
  group.add(curb);

  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 22),
    new THREE.MeshStandardMaterial({ color: 0x5c7c4f, roughness: 0.96 }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.06, STORE_BOUNDS.maxZ + 52.0);
  group.add(grass);

  // Exterior parked cars (composite multi-part silhouettes visible through storefront glass!)
  const makeParkedCar = (x: number, z: number, colorHex: number, rotY = 0) => {
    const car = new THREE.Group();
    car.position.set(x, 0, z);
    car.rotation.y = rotY;
    const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.28, metalness: 0.55 });
    const winMat = new THREE.MeshStandardMaterial({ color: 0x2a3946, roughness: 0.12, metalness: 0.4 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.9 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.68, 4.3), paint);
    chassis.position.y = 0.62;
    car.add(chassis);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 2.25), paint);
    cabin.position.set(0, 1.2, -0.15);
    car.add(cabin);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.44, 2.0), winMat);
    windshield.position.set(0, 1.18, -0.15);
    car.add(windshield);
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-0.95, 1.3], [0.95, 1.3], [-0.95, -1.3], [0.95, -1.3]]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.32, wz);
      car.add(w);
    }
    group.add(car);
  };
  makeParkedCar(-10.5, STORE_BOUNDS.maxZ + 11.2, 0x3b4e63, 0.03);
  makeParkedCar(-1.8, STORE_BOUNDS.maxZ + 11.4, 0xd8dce0, -0.02);
  makeParkedCar(14.0, STORE_BOUNDS.maxZ + 11.5, 0x7c3228, 0.02);

  // Exterior boulevard trees & lamp posts
  const extTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.9 });
  const extLeafMat = new THREE.MeshStandardMaterial({ color: 0x457042, roughness: 0.82 });
  for (const tx of [-20, -6.5, 6.5, 20.5]) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.8, 8), extTrunkMat);
    tr.position.set(tx, 1.4, STORE_BOUNDS.maxZ + 7.2);
    group.add(tr);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.55, 10, 8), extLeafMat);
    canopy.position.set(tx, 3.6, STORE_BOUNDS.maxZ + 7.2);
    canopy.scale.set(1, 0.86, 1);
    group.add(canopy);
  }
  for (const lx of [-15, 0, 15]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.0, 8), darkTrimMat);
    post.position.set(lx, 3.0, STORE_BOUNDS.maxZ + 15.0);
    group.add(post);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.22), darkTrimMat);
    arm.position.set(lx, 5.95, STORE_BOUNDS.maxZ + 14.5);
    group.add(arm);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.18), new THREE.MeshBasicMaterial({ color: 0xfff8e1 }));
    bulb.position.set(lx, 5.88, STORE_BOUNDS.maxZ + 14.2);
    group.add(bulb);
  }

  // Subtle green entrance welcome runner mats (offset Y=+0.015 to avoid z-fighting)
  const matGeo = new THREE.BoxGeometry(5.6, 0.018, 2.2);
  const runnerMat = new THREE.MeshStandardMaterial({ color: 0x263832, roughness: 0.96 });
  const entranceMat = new THREE.Mesh(matGeo, runnerMat);
  entranceMat.position.set(11.5, 0.009, 17.5);
  group.add(entranceMat);

  const exitMat = new THREE.Mesh(matGeo, runnerMat);
  exitMat.position.set(-11.5, 0.009, 17.5);
  group.add(exitMat);

  // --- 2. Perimeter Walls & Storefront Glass ---
  // Back wall (North, Z = minZ) with architectural wood-slat upper bulkhead
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(floorW + 0.6, ceilY, 0.4), wallMat);
  backWall.position.set(centerX, ceilY / 2, STORE_BOUNDS.minZ - 0.2);
  backWall.receiveShadow = true;
  group.add(backWall);

  const backSoffit = new THREE.Mesh(new THREE.BoxGeometry(floorW, 1.5, 0.35), woodSlatMat);
  backSoffit.position.set(centerX, ceilY - 1.15, STORE_BOUNDS.minZ + 0.14);
  group.add(backSoffit);

  // Back wall promotional FreshMart hero banner
  const backBannerTex = trackTex(
    createStoreBannerTexture(
      'FRESHMART MARKET',
      'Fresh Produce · Artisan Bakery · Daily Essentials',
      '#1A4D3E',
      '#D97706',
      anisotropy,
    ),
  );
  const backBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 3.0),
    new THREE.MeshStandardMaterial({ map: backBannerTex, roughness: 0.58 }),
  );
  backBanner.position.set(0, 4.1, STORE_BOUNDS.minZ + 0.28);
  group.add(backBanner);

  // Back wall continuous refrigerated/display perimeter strip
  const backCounter = new THREE.Mesh(
    new THREE.BoxGeometry(floorW - 2, 1.15, 1.5),
    new THREE.MeshStandardMaterial({ color: 0x333c45, roughness: 0.48, metalness: 0.25 }),
  );
  backCounter.position.set(0, 0.575, STORE_BOUNDS.minZ + 0.85);
  backCounter.receiveShadow = true;
  group.add(backCounter);

  const backCounterTop = new THREE.Mesh(
    new THREE.BoxGeometry(floorW - 1.8, 0.1, 1.62),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 }),
  );
  backCounterTop.position.set(0, 1.18, STORE_BOUNDS.minZ + 0.85);
  group.add(backCounterTop);

  // Left & Right walls
  for (const side of [-1, 1]) {
    const xPos = side === -1 ? STORE_BOUNDS.minX - 0.2 : STORE_BOUNDS.maxX + 0.2;
    const wMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, ceilY, floorD + 0.6), wallMat);
    wMesh.position.set(xPos, ceilY / 2, centerZ);
    wMesh.receiveShadow = true;
    group.add(wMesh);

    const sideBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.9, floorD),
      side === -1 ? new THREE.MeshStandardMaterial({ color: 0x2e6b3f, roughness: 0.62 }) : woodWarmMat,
    );
    sideBand.position.set(side === -1 ? STORE_BOUNDS.minX + 0.08 : STORE_BOUNDS.maxX - 0.08, 4.1, centerZ);
    group.add(sideBand);
  }

  // Front Storefront Glass Wall (South, Z = maxZ) with mullions & sliding glass doors
  const frontZ = STORE_BOUNDS.maxZ;
  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(floorW + 0.6, 2.2, 0.45), greenBrandMat);
  frontHeader.position.set(centerX, ceilY - 1.1, frontZ);
  group.add(frontHeader);

  // Hero storefront interior/above-door signage
  const entranceBannerTex = trackTex(
    createStoreBannerTexture('ENTRANCE', 'Welcome to FreshMart · Carts Available', '#12352B', '#34D399', anisotropy),
  );
  const entranceSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 1.1),
    new THREE.MeshStandardMaterial({ map: entranceBannerTex, roughness: 0.5 }),
  );
  entranceSign.position.set(11.5, 4.5, frontZ - 0.24);
  entranceSign.rotation.y = Math.PI;
  group.add(entranceSign);

  const exitBannerTex = trackTex(
    createStoreBannerTexture('EXIT', 'Thank You for Shopping FreshMart', '#182026', '#F59E0B', anisotropy),
  );
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 1.1),
    new THREE.MeshStandardMaterial({ map: exitBannerTex, roughness: 0.5 }),
  );
  exitSign.position.set(-11.5, 4.5, frontZ - 0.24);
  exitSign.rotation.y = Math.PI;
  group.add(exitSign);

  // Static storefront glass glazing panels around entrance & exit openings
  const glassPanels: Array<[number, number]> = [
    [-18.0, 8.2],
    [0.0, 17.8],
    [18.0, 8.2],
  ];
  for (const [gx, gw] of glassPanels) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(gw, 4.4, 0.08), glassMat);
    pane.position.set(gx, 2.2, frontZ);
    group.add(pane);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.42, 0.22), darkTrimMat);
    sill.position.set(gx, 0.21, frontZ);
    group.add(sill);
  }

  // Vertical mullions along storefront
  for (let mx = -22; mx <= 22; mx += 4.4) {
    const mul = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.5, 0.2), darkTrimMat);
    mul.position.set(mx, 2.25, frontZ);
    group.add(mul);
  }

  // Automatic sliding glass doors (Entrance at X=+11.5, Exit at X=-11.5)
  const makeDoorPanel = (x: number) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.6, 0.06), glassMat);
    panel.position.set(x, 1.8, frontZ - 0.05);
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.1, 0.09), darkTrimMat);
    frameTop.position.set(0, 1.75, 0);
    const frameSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.6, 0.09), darkTrimMat);
    frameSide.position.set(0.92, 0, 0);
    panel.add(frameTop, frameSide);
    group.add(panel);
    return panel;
  };
  const entranceDoorLeft = makeDoorPanel(10.52);
  const entranceDoorRight = makeDoorPanel(12.48);
  const exitDoorLeft = makeDoorPanel(-12.48);
  const exitDoorRight = makeDoorPanel(-10.52);

  // --- 3. Ceiling Grid, Structural Trusses & Hanging Linear LED Fixtures ---
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(floorW + 1, floorD + 1),
    new THREE.MeshStandardMaterial({ map: ceilingTex, roughness: 0.92, metalness: 0.02 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(centerX, ceilY, centerZ);
  group.add(ceiling);

  // Steel roof beams across store width (InstancedMesh for efficiency!)
  const beamPositions = [-14, -8.5, -3, 2.5, 8, 13.5];
  const beamGeo = new THREE.BoxGeometry(floorW, 0.24, 0.22);
  const beamInst = new THREE.InstancedMesh(beamGeo, darkTrimMat, beamPositions.length);
  const _m = new THREE.Matrix4();
  beamPositions.forEach((bz, i) => {
    _m.makeTranslation(centerX, ceilY - 0.14, bz);
    beamInst.setMatrixAt(i, _m);
  });
  beamInst.computeBoundingSphere();
  group.add(beamInst);

  // Linear suspended LED light fixtures running down every aisle + concourse
  const ledHousingMat = new THREE.MeshStandardMaterial({ color: 0x2f373f, roughness: 0.45, metalness: 0.6 });
  const ledStripMat = new THREE.MeshBasicMaterial({ color: 0xfffaf0 });
  const lightXs = AISLES.map((a) => a.corridorX);
  const ledCount = lightXs.length * 2 + 5;
  const housingInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.08, 6.2), ledHousingMat, ledCount);
  const stripInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.18, 6.0), ledStripMat, ledCount);
  let li = 0;
  const addLightBar = (x: number, y: number, z: number, rotY = 0) => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    _m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    housingInst.setMatrixAt(li, _m);

    const qStrip = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    _m.compose(new THREE.Vector3(x, y - 0.044, z), qStrip, new THREE.Vector3(1, 1, 1));
    stripInst.setMatrixAt(li, _m);
    li++;
  };
  for (const ax of lightXs) {
    addLightBar(ax, ceilY - 0.9, -6.5);
    addLightBar(ax, ceilY - 0.9, 0.5);
  }
  for (let cx = -16; cx <= 16; cx += 8) {
    addLightBar(cx, ceilY - 0.9, 11.2, Math.PI / 2);
  }
  housingInst.computeBoundingSphere();
  stripInst.computeBoundingSphere();
  group.add(housingInst, stripInst);

  // Architectural Ceiling Skylights & Subtle Soft Daylight Sunbeams
  const skyPanelMat = new THREE.MeshBasicMaterial({ color: 0xf4faff });
  const sunbeamMat = new THREE.MeshBasicMaterial({
    color: 0xfff8e6,
    transparent: true,
    opacity: 0.045,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (const [skx, skz, skw, skd] of [
    [-8, 9.2, 7.5, 2.2],
    [8, 9.2, 7.5, 2.2],
    [0, -2.5, 4.6, 8.2],
  ] as Array<[number, number, number, number]>) {
    const well = new THREE.Mesh(new THREE.BoxGeometry(skw + 0.4, 0.22, skd + 0.4), darkTrimMat);
    well.position.set(skx, ceilY - 0.12, skz);
    group.add(well);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(skw, skd), skyPanelMat);
    pane.rotation.x = Math.PI / 2;
    pane.position.set(skx, ceilY - 0.24, skz);
    group.add(pane);

    const beam = new THREE.Mesh(new THREE.PlaneGeometry(skw * 0.85, 5.4), sunbeamMat);
    beam.position.set(skx - 0.35, ceilY - 2.9, skz - 0.35);
    beam.rotation.z = -0.18;
    group.add(beam);
  }

  // Structural interior columns at outer corners of concourse
  const colPositions = [
    [-19.5, 9.2],
    [19.5, 9.2],
    [-19.5, -14.2],
    [19.5, -14.2],
  ];
  const colMat = new THREE.MeshStandardMaterial({ color: 0xe3e0d8, roughness: 0.72 });
  for (const [cx, cz] of colPositions) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, ceilY, 0.62), colMat);
    col.position.set(cx, ceilY / 2, cz);
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);
    const colBase = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.7), greenBrandMat);
    colBase.position.set(cx, 0.2, cz);
    group.add(colBase);
  }

  // --- 4. Themed Gondola Shelving Runs (All 10 Aisles!) ---
  const buildGondolaFrame = (x: number, depth: number, isWall: boolean, themeLeft: AisleDefinition | null, themeRight: AisleDefinition | null) => {
    const rack = new THREE.Group();
    rack.position.set(x, 0, GONDOLA_CENTER_Z);

    const frameColor =
      themeLeft?.fixtureTheme === 'electronics' || themeRight?.fixtureTheme === 'electronics'
        ? 0x1e252c
        : themeLeft?.fixtureTheme === 'produce' || themeRight?.fixtureTheme === 'bakery'
          ? 0x7a5433
          : themeLeft?.fixtureTheme === 'frozen' || themeRight?.fixtureTheme === 'dairy'
            ? 0xdfe7ee
            : 0xf0f2f4;

    const frameMat = new THREE.MeshStandardMaterial({
      color: frameColor,
      roughness: frameColor === 0x1e252c ? 0.36 : 0.48,
      metalness: frameColor === 0x7a5433 ? 0.05 : 0.35,
    });

    // Center spine backpanel
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.38, GONDOLA_LENGTH), darkTrimMat);
    spine.position.y = 1.19;
    spine.castShadow = true;
    spine.receiveShadow = true;
    rack.add(spine);

    // Base kickplate
    const base = new THREE.Mesh(new THREE.BoxGeometry(depth, 0.34, GONDOLA_LENGTH + 0.16), darkTrimMat);
    base.position.y = 0.17;
    base.receiveShadow = true;
    rack.add(base);

    // Shelf decks
    for (const sy of SHELF_LEVELS) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(depth, 0.045, GONDOLA_LENGTH), frameMat);
      board.position.y = sy - 0.022;
      board.receiveShadow = true;
      rack.add(board);

      // Crisp price rail edge trim
      const edgeOffsets = isWall ? (themeLeft ? [-depth / 2] : [depth / 2]) : [-depth / 2, depth / 2];
      for (const eo of edgeOffsets) {
        const railColor =
          eo < 0 ? themeLeft?.accentColor || '#1A4D3E' : themeRight?.accentColor || '#1A4D3E';
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.025, 0.052, GONDOLA_LENGTH),
          new THREE.MeshStandardMaterial({ color: railColor, roughness: 0.4 }),
        );
        rail.position.set(eo, sy - 0.022, 0);
        rack.add(rail);
      }
    }

    // Top crown header bar
    const crown = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.08, 0.18, GONDOLA_LENGTH + 0.2), frameMat);
    crown.position.y = 2.36;
    rack.add(crown);

    // Vertical divider uprights every 3m
    for (let uz = -GONDOLA_LENGTH / 2; uz <= GONDOLA_LENGTH / 2 + 0.01; uz += 3.0) {
      const upright = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.04, 2.38, 0.065), steelMat);
      upright.position.set(0, 1.19, uz);
      rack.add(upright);
    }

    // Glass doors with condensation/frost sheen on Frozen Foods faces (Aisle 6 corridorX = +2)
    const addGlassDoors = (side: -1 | 1) => {
      const doorFrameX = side * (depth / 2 + 0.03);
      for (let dz = -6.0; dz <= 6.0; dz += 3.0) {
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.98, 2.86), frostGlassMat);
        glass.position.set(doorFrameX, 1.32, dz);
        rack.add(glass);

        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.65, 8), steelMat);
        handle.position.set(doorFrameX + side * 0.045, 1.25, dz + 0.15);
        rack.add(handle);

        // Cool vertical LED strip inside chiller/freezer bay
        const led = new THREE.Mesh(
          new THREE.BoxGeometry(0.02, 1.9, 0.03),
          new THREE.MeshBasicMaterial({ color: 0xdff6ff }),
        );
        led.position.set(doorFrameX - side * 0.04, 1.32, dz - 1.32);
        rack.add(led);
      }
    };

    if (themeLeft?.fixtureTheme === 'frozen') addGlassDoors(-1);
    if (themeRight?.fixtureTheme === 'frozen') addGlassDoors(1);

    // Warm LED glow strip under Dairy / Bakery / Electronics crowns
    if (themeLeft?.fixtureTheme === 'dairy' || themeLeft?.fixtureTheme === 'bakery' || themeLeft?.fixtureTheme === 'electronics') {
      const c =
        themeLeft.fixtureTheme === 'bakery'
          ? 0xffe4b5
          : themeLeft.fixtureTheme === 'electronics'
            ? 0x7dd3fc
            : 0xe0f2fe;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, GONDOLA_LENGTH - 0.3), new THREE.MeshBasicMaterial({ color: c }));
      strip.position.set(-depth / 2 + 0.04, 2.24, 0);
      rack.add(strip);
    }
    if (themeRight?.fixtureTheme === 'dairy' || themeRight?.fixtureTheme === 'bakery' || themeRight?.fixtureTheme === 'electronics') {
      const c =
        themeRight.fixtureTheme === 'bakery'
          ? 0xffe4b5
          : themeRight.fixtureTheme === 'electronics'
            ? 0x7dd3fc
            : 0xe0f2fe;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, GONDOLA_LENGTH - 0.3), new THREE.MeshBasicMaterial({ color: c }));
      strip.position.set(depth / 2 - 0.04, 2.24, 0);
      rack.add(strip);
    }

    // Front promotional endcap facing main entrance concourse
    if (!isWall && (themeLeft || themeRight)) {
      const endAisle = themeRight || themeLeft!;
      const endcap = new THREE.Mesh(
        new THREE.BoxGeometry(depth, 1.9, 0.55),
        new THREE.MeshStandardMaterial({ color: endAisle.signBg, roughness: 0.5 }),
      );
      endcap.position.set(0, 0.95, GONDOLA_LENGTH / 2 + 0.32);
      endcap.castShadow = true;
      rack.add(endcap);

      const promoTex = trackTex(
        createEndcapPromoTexture(
          endAisle.shortName.toUpperCase(),
          endAisle.tagline,
          endAisle.signBg,
          endAisle.accentColor,
          anisotropy,
        ),
      );
      const promoBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(depth + 0.08, 0.56),
        new THREE.MeshStandardMaterial({ map: promoTex, roughness: 0.52 }),
      );
      promoBoard.position.set(0, 2.15, GONDOLA_LENGTH / 2 + 0.61);
      rack.add(promoBoard);
    }

    group.add(rack);
  };

  // Left outer wall rack (faces Aisle 1 = corridorX -18)
  buildGondolaFrame(LEFT_WALL_RACK_X, WALL_RACK_DEPTH, true, null, AISLES[0]);
  // Right outer wall rack (faces Aisle 10 = corridorX +18)
  buildGondolaFrame(RIGHT_WALL_RACK_X, WALL_RACK_DEPTH, true, AISLES[9], null);
  // 9 inner double-sided racks between AISLES[i] and AISLES[i+1]
  INNER_RACK_XS.forEach((rx, idx) => {
    buildGondolaFrame(rx, GONDOLA_DEPTH, false, AISLES[idx], AISLES[idx + 1]);
  });

  // --- 5. Overhead Double-Sided Hanging Aisle Signs (1 through 10) ---
  const aisleSignMaterials = new Map<
    number,
    { normal: THREE.MeshStandardMaterial; active: THREE.MeshStandardMaterial; meshes: THREE.Mesh[] }
  >();
  const signGeo = new THREE.BoxGeometry(2.65, 0.88, 0.1);
  const rodGeo = new THREE.CylinderGeometry(0.02, 0.02, ceilY - 4.5, 8);

  for (const aisle of AISLES) {
    const texNormal = trackTex(createAisleSignTexture(aisle, anisotropy, false));
    const texActive = trackTex(createAisleSignTexture(aisle, anisotropy, true));
    const normalMat = new THREE.MeshStandardMaterial({
      map: texNormal,
      roughness: 0.42,
      emissive: new THREE.Color(aisle.signBg),
      emissiveIntensity: 0.18,
    });
    const activeMat = new THREE.MeshStandardMaterial({
      map: texActive,
      roughness: 0.35,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 0.48,
    });

    const sideFrame = new THREE.MeshStandardMaterial({ color: 0x1e242a, roughness: 0.4, metalness: 0.5 });
    const meshes: THREE.Mesh[] = [];

    for (const sz of [GONDOLA_Z_MAX + 0.15, -3.0]) {
      const sign = new THREE.Mesh(signGeo, [
        sideFrame,
        sideFrame,
        sideFrame,
        sideFrame,
        normalMat,
        normalMat,
      ]);
      sign.position.set(aisle.corridorX, 4.18, sz);
      group.add(sign);
      meshes.push(sign);

      // Twin suspension steel rods to ceiling
      for (const rx of [-0.95, 0.95]) {
        const rod = new THREE.Mesh(rodGeo, steelMat);
        rod.position.set(aisle.corridorX + rx, 4.18 + (ceilY - 4.18) / 2, sz);
        group.add(rod);
      }
    }

    aisleSignMaterials.set(aisle.id, { normal: normalMat, active: activeMat, meshes });
  }

  // --- 6. Populate Shelves with Interactive Product Instances & Price Rails ---
  const rawSlots = buildShelfSlots();
  const shelfSlots: ActiveShelfSlot[] = [];

  for (const slot of rawSlots) {
    const product = PRODUCT_MAP[slot.productId];
    if (!product) continue;

    // Place crisp price rail tag flush on shelf lip directly beneath the product group
    const prTex = trackTex(createPriceRailTexture(product, anisotropy));
    const prPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.54, 0.11),
      new THREE.MeshStandardMaterial({ map: prTex, roughness: 0.5 }),
    );
    prPlate.position.set(
      slot.x + slot.facingX * 0.165,
      slot.surfaceY - 0.032,
      slot.z,
    );
    prPlate.rotation.y = slot.facingX > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(prPlate);

    // Arrange up to 6 stocked copies (3 wide × 2 deep) centered over the price tag
    const stockCount = Math.min(product.initialStock, 6);
    const meshes: THREE.Group[] = [];
    const offsetsZ = [-0.24, 0, 0.24];

    for (let i = 0; i < stockCount; i++) {
      const m = productFactory.buildProductMesh(product);
      const colZ = slot.z + offsetsZ[i % 3];
      const backDepth = Math.floor(i / 3) * -0.17 * slot.facingX;
      m.position.set(slot.x + backDepth, slot.surfaceY, colZ);
      m.rotation.y = slot.facingX > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(m);
      meshes.push(m);
    }

    shelfSlots.push({
      ...slot,
      meshes,
      remainingStock: stockCount,
      initialStock: stockCount,
    });
  }

  // --- 7. Checkout Counters (5 Lanes + Cashiers + Lane Lights) ---
  for (const lane of CHECKOUT_LANES) {
    const cg = new THREE.Group();
    cg.position.set(lane.x, 0, lane.z);

    // Counter cabinet
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(CHECKOUT_WIDTH, 0.88, CHECKOUT_LENGTH),
      new THREE.MeshStandardMaterial({ color: 0xe7e5e0, roughness: 0.55 }),
    );
    body.position.y = 0.44;
    body.castShadow = true;
    body.receiveShadow = true;
    cg.add(body);

    // Green accent side stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(CHECKOUT_WIDTH + 0.03, 0.16, CHECKOUT_LENGTH - 0.1),
      greenBrandMat,
    );
    stripe.position.y = 0.72;
    cg.add(stripe);

    // Animated ribbed conveyor belt (UV scrolled during checkout!)
    const beltMat = new THREE.MeshStandardMaterial({ map: conveyorTex, roughness: 0.82 });
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.9), beltMat);
    belt.rotation.x = -Math.PI / 2;
    belt.position.set(0.22, 0.892, -0.58);
    cg.add(belt);

    // Recessed barcode scanner window plate
    const scannerPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.65 }),
    );
    scannerPlate.rotation.x = -Math.PI / 2;
    scannerPlate.position.set(0.22, 0.895, 0.48);
    cg.add(scannerPlate);

    // Stainless steel bagging deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 1.2), steelMat);
    deck.position.set(0.18, 0.89, 1.15);
    cg.add(deck);

    // POS Terminal monitor facing cashier
    const posTex = trackTex(createPosScreenTexture(lane.id, anisotropy));
    const monitorStand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), darkTrimMat);
    monitorStand.position.set(-0.36, 1.05, 0.35);
    cg.add(monitorStand);
    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.28, 0.04),
      [
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        new THREE.MeshBasicMaterial({ map: posTex }),
        new THREE.MeshBasicMaterial({ map: posTex }),
      ],
    );
    monitor.position.set(-0.36, 1.28, 0.35);
    cg.add(monitor);

    // Tall illuminated lane number pole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 8), steelMat);
    pole.position.set(-0.48, 1.98, 0.85);
    cg.add(pole);

    const lampBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.38, 0.32),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: new THREE.Color(0x10b981),
        emissiveIntensity: 0.65,
        roughness: 0.25,
      }),
    );
    lampBox.position.set(-0.48, 3.18, 0.85);
    cg.add(lampBox);

    // Cashier mannequin behind counter
    const cashier = makeCashierFigure(lane.id % 2 === 0 ? 0xf5f5f4 : 0xdbeafe);
    cashier.position.set(-1.12, 0, 0.35);
    cashier.rotation.y = Math.PI / 2;
    cg.add(cashier);

    group.add(cg);
  }

  // Active Checkout Barcode Scanner Red Laser Beam (Checkout Lane 3)
  const lane3 = CHECKOUT_LANES[2];
  const laserMat = new THREE.MeshBasicMaterial({
    color: 0xff2b2b,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const checkoutLaser = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.24), laserMat);
  checkoutLaser.position.set(lane3.x + 0.22, 1.01, lane3.z + 0.48);
  checkoutLaser.rotation.x = -0.35;
  group.add(checkoutLaser);

  // --- 7b. Aisle 1 Overhead Produce Mister Bar & Fine Drifting Mist Particles ---
  const mistBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 11.5, 10),
    steelMat,
  );
  mistBar.rotation.x = Math.PI / 2;
  mistBar.position.set(-19.85, 2.38, GONDOLA_CENTER_Z);
  group.add(mistBar);

  const produceMistCount = 46;
  const pMistPos = new Float32Array(produceMistCount * 3);
  const pMistBaseY = new Float32Array(produceMistCount);
  const pMistPhase = new Float32Array(produceMistCount);
  for (let i = 0; i < produceMistCount; i++) {
    pMistPos[i * 3] = -19.65 + (Math.random() - 0.5) * 0.45;
    pMistBaseY[i] = 1.15 + Math.random() * 1.15;
    pMistPos[i * 3 + 1] = pMistBaseY[i];
    pMistPos[i * 3 + 2] = GONDOLA_CENTER_Z + (Math.random() - 0.5) * 10.8;
    pMistPhase[i] = Math.random() * Math.PI * 2;
  }
  const pMistGeo = new THREE.BufferGeometry();
  pMistGeo.setAttribute('position', new THREE.BufferAttribute(pMistPos, 3));
  const pMistMat = new THREE.PointsMaterial({
    map: mistTex,
    size: 0.42,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    color: 0xe0f7ff,
  });
  const produceMistPoints = new THREE.Points(pMistGeo, pMistMat);
  group.add(produceMistPoints);

  // --- 7c. Aisle 6 Freezer Cool Condensation Mist Wisps ---
  const freezerMistCount = 34;
  const fMistPos = new Float32Array(freezerMistCount * 3);
  const fMistPhase = new Float32Array(freezerMistCount);
  for (let i = 0; i < freezerMistCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    fMistPos[i * 3] = 2 + side * (1.28 + Math.random() * 0.25);
    fMistPos[i * 3 + 1] = 0.25 + Math.random() * 0.85;
    fMistPos[i * 3 + 2] = GONDOLA_CENTER_Z + (Math.random() - 0.5) * 12.2;
    fMistPhase[i] = Math.random() * Math.PI * 2;
  }
  const fMistGeo = new THREE.BufferGeometry();
  fMistGeo.setAttribute('position', new THREE.BufferAttribute(fMistPos, 3));
  const fMistMat = new THREE.PointsMaterial({
    map: mistTex,
    size: 0.55,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    color: 0xdff2ff,
  });
  const freezerMistPoints = new THREE.Points(fMistGeo, fMistMat);
  group.add(freezerMistPoints);

  // --- 8. Shopping Cart Corral (Entrance Right) & Spare Nested Carts ---
  const corralFrame = new THREE.Group();
  corralFrame.position.set(18.5, 0, 16.4);
  for (const rz of [-1.7, 1.7]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.85, 0.09), steelMat);
    rail.position.set(0, 0.425, rz);
    corralFrame.add(rail);
  }
  group.add(corralFrame);

  // 4 nested spare shopping carts
  for (let i = 0; i < 4; i++) {
    const spare = buildShoppingCartMesh(wireTex).group;
    spare.position.set(17.2 + i * 0.72, 0, 16.4);
    spare.rotation.y = -Math.PI / 2;
    group.add(spare);
  }

  // --- 9. Welcome Promo Display Island + Indoor Potted Trees ---
  const promoIsland = new THREE.Group();
  promoIsland.position.set(7.7, 0, 11.4);
  const tableBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.82, 1.35), woodWarmMat);
  tableBase.position.y = 0.41;
  tableBase.castShadow = true;
  tableBase.receiveShadow = true;
  promoIsland.add(tableBase);
  const tableTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.52, 0.08, 1.46),
    new THREE.MeshStandardMaterial({ color: 0xf5f4f0, roughness: 0.45 }),
  );
  tableTop.position.y = 0.86;
  promoIsland.add(tableTop);
  // Decorate island with fresh fruit baskets
  ['prod-apples', 'prod-oranges', 'bake-croissants', 'bev-oj'].forEach((pid, idx) => {
    const def = PRODUCT_MAP[pid];
    if (!def) return;
    const item = productFactory.buildProductMesh(def);
    item.position.set(-0.78 + idx * 0.52, 0.9, idx % 2 === 0 ? -0.22 : 0.22);
    item.scale.setScalar(1.18);
    promoIsland.add(item);
  });
  group.add(promoIsland);

  const plantSpots: Array<[number, number]> = [
    [15.0, 17.6],
    [8.2, 17.6],
    [-8.2, 17.6],
    [-15.2, 17.6],
    [-20.8, 9.2],
    [20.8, 9.2],
  ];
  for (const [px, pz] of plantSpots) {
    const plant = makePottedPlant();
    plant.position.set(px, 0, pz);
    group.add(plant);
  }

  // --- 10. Interactive Shelf Selection Ring & Guided Navigation Path ---
  const highlightRing = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.24, 24),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    }),
  );
  highlightRing.renderOrder = 20;
  highlightRing.visible = false;
  group.add(highlightRing);

  const navPathGroup = new THREE.Group();
  group.add(navPathGroup);

  const navBeacon = new THREE.Group();
  const beaconDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: new THREE.Color(0x059669),
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.3,
    }),
  );
  beaconDiamond.position.y = 2.95;
  navBeacon.add(beaconDiamond);
  navBeacon.visible = false;
  group.add(navBeacon);

  const chevronGeo = new THREE.ConeGeometry(0.22, 0.42, 3);
  chevronGeo.rotateX(Math.PI / 2);
  const chevronMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.78,
  });

  let activeAisleId: number | null = null;

  const updateNavHighlight = (
    aisleId: number | null,
    route: Array<{ x: number; z: number }>,
    targetPos: { x: number; z: number } | null,
  ) => {
    // Reset previous aisle overhead sign material
    if (activeAisleId !== null && activeAisleId !== aisleId) {
      const prev = aisleSignMaterials.get(activeAisleId);
      if (prev) {
        for (const m of prev.meshes) {
          const mats = m.material as THREE.MeshStandardMaterial[];
          mats[4] = prev.normal;
          mats[5] = prev.normal;
        }
      }
    }
    activeAisleId = aisleId;
    if (aisleId !== null) {
      const next = aisleSignMaterials.get(aisleId);
      if (next) {
        for (const m of next.meshes) {
          const mats = m.material as THREE.MeshStandardMaterial[];
          mats[4] = next.active;
          mats[5] = next.active;
        }
      }
    }

    // Rebuild floor navigation chevron ribbon
    while (navPathGroup.children.length > 0) {
      navPathGroup.remove(navPathGroup.children[0]);
    }
    if (route.length >= 2) {
      for (let i = 0; i < route.length - 1; i++) {
        const a = route[i];
        const b = route[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        const angle = Math.atan2(dx, dz);
        const steps = Math.max(1, Math.floor(dist / 1.45));
        for (let s = 1; s <= steps; s++) {
          const t = s / (steps + 0.5);
          const ch = new THREE.Mesh(chevronGeo, chevronMat);
          ch.position.set(a.x + dx * t, 0.04, a.z + dz * t);
          ch.rotation.y = angle;
          ch.scale.set(1, 0.2, 1);
          navPathGroup.add(ch);
        }
      }
    }

    if (targetPos) {
      navBeacon.position.set(targetPos.x, 0, targetPos.z);
      navBeacon.visible = true;
    } else {
      navBeacon.visible = false;
    }
  };

  const updateStockVisual = (productId: string, remaining: number) => {
    const matching = shelfSlots.filter((s) => s.productId === productId);
    for (const slot of matching) {
      slot.remainingStock = Math.max(0, Math.min(slot.initialStock, remaining));
      slot.meshes.forEach((m, idx) => {
        m.visible = idx < slot.remainingStock;
      });
    }
  };

  const resetAllStock = () => {
    for (const slot of shelfSlots) {
      slot.remainingStock = slot.initialStock;
      for (const m of slot.meshes) {
        m.visible = true;
      }
    }
  };

  const updateAtmosphere = (
    dt: number,
    elapsed: number,
    conveyorSpeed: number,
    laserActive: number,
    laserLane?: { x: number; z: number },
  ) => {
    // Scroll conveyor belt texture smoothly
    conveyorTex.offset.y -= dt * conveyorSpeed;

    // Position and flash red barcode scanner laser on the active checkout lane
    if (laserLane) {
      checkoutLaser.position.set(laserLane.x + 0.22, 1.01, laserLane.z + 0.48);
    }
    laserMat.opacity = laserActive > 0.01 ? 0.52 * laserActive : 0;

    // Gentle drifting produce mist (Aisle 1)
    const pAttr = pMistGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < produceMistCount; i++) {
      const cyc = (elapsed * 0.48 + pMistPhase[i]) % 1.0;
      pAttr.setY(i, 2.34 - cyc * 1.15);
    }
    pAttr.needsUpdate = true;
    pMistMat.opacity = 0.26 + Math.sin(elapsed * 1.4) * 0.08;

    // Soft cool mist drifting gently near Aisle 6 freezer seals
    const fAttr = fMistGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < freezerMistCount; i++) {
      fAttr.setY(i, 0.22 + ((elapsed * 0.22 + fMistPhase[i]) % 0.72));
    }
    fAttr.needsUpdate = true;
  };

  const dispose = () => {
    disposableTextures.forEach((t) => t.dispose());
    pMistGeo.dispose();
    pMistMat.dispose();
    fMistGeo.dispose();
    fMistMat.dispose();
    laserMat.dispose();
    productFactory.dispose();
  };

  return {
    group,
    shelfSlots,
    entranceDoorLeft,
    entranceDoorRight,
    exitDoorLeft,
    exitDoorRight,
    aisleSignMaterials,
    highlightRing,
    navPathGroup,
    navBeacon,
    productFactory,
    updateAtmosphere,
    updateNavHighlight,
    updateStockVisual,
    resetAllStock,
    dispose,
  };
}
