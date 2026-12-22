import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AISLES, PRODUCT_MAP } from '../data/catalog';
import type {
  CartItem,
  GamePhase,
  NavTarget,
  PlayerMapState,
  ShelfInteractPrompt,
} from '../types/store';
import {
  buildStoreColliders,
  CHECKOUT_LANES,
  computeStoreRoute,
  ENTRANCE_POS,
  getAisleIdAtPosition,
  STORE_BOUNDS,
} from './layout';
import { buildSupermarketScene, type ActiveShelfSlot, type SupermarketSceneRefs } from './supermarketScene';
import { buildShopperRig, type ShopperRig } from './characterAndCart';
import { StoreAudio } from './audio';

export interface EngineCallbacks {
  onPhaseReady: () => void;
  onPromptChange: (prompt: ShelfInteractPrompt | null) => void;
  onMapUpdate: (state: PlayerMapState) => void;
  onPickProduct: (productId: string) => void;
  onCheckoutTrigger: () => void;
  onPauseToggle: () => void;
}

interface ActivePickupAnim {
  productId: string;
  slot: ActiveShelfSlot;
  flyingMesh: THREE.Group;
  startPos: THREE.Vector3;
  progress: number; // 0..1
  duration: number;
  droppedSoundPlayed: boolean;
  pickSide: number;
}

// Module-scope reusable scratch math objects (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SupermarketEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private storeScene: SupermarketSceneRefs;
  private shopper: ShopperRig;
  public audio = new StoreAudio();
  private colliders = buildStoreColliders();
  private isSoftwareGl: boolean;

  private phase: GamePhase = 'welcome';
  private frameId = 0;
  private disposed = false;
  private lastTs = 0;
  private elapsed = 0;

  // Player kinematics
  private playerX = ENTRANCE_POS.x;
  private playerZ = ENTRANCE_POS.z;
  private heading = ENTRANCE_POS.heading; // radians, 0 = +Z, PI = -Z
  private speed = 0;
  private turnRate = 0;
  private wheelSpin = 0;

  // Camera orbit state (relative to behind shopper)
  private camYawOffset = 0;
  private camPitch = 0.34;
  private camDist = 4.6;
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();

  // Damped camera position & target
  private smoothCamPos = new THREE.Vector3(14, 4.2, 20);
  private smoothLookTarget = new THREE.Vector3(0, 1.8, -2);

  // Automatic sliding doors state
  private entranceOpen = 0;
  private exitOpen = 0;
  private wasEntranceNear = false;
  private wasExitNear = false;

  // Held inputs
  private keys = new Set<string>();

  // Interaction & animation state
  private currentPrompt: ShelfInteractPrompt | null = null;
  private nearestSlot: ActiveShelfSlot | null = null;
  private pickupAnim: ActivePickupAnim | null = null;

  // Navigation target state
  private navTarget: NavTarget | null = null;
  private navRoute: Array<{ x: number; z: number }> = [];
  private lastMapPush = 0;
  private lastRouteRecalc = 0;

  // Track last stock map so basket updates stay synced
  private cartItems: CartItem[] = [];

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer setup (ACES Filmic + sRGB + Software WebGL safe)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.cursor = 'grab';

    // Scene + soft bright horizon atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdde6ec);
    this.scene.fog = new THREE.Fog(0xdde6ec, 38, 86);

    // Procedural RoomEnvironment PMREM for crisp reflections on chrome carts & glass doors
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera
    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.12, 120);

    // Studio Supermarket Lighting Rig (warm key + cool sky/ground hemi + gentle rim fill, 1 shadow caster!)
    const hemi = new THREE.HemisphereLight(0xf4f8ff, 0xcfc7b8, 0.92);
    hemi.position.set(0, 12, 0);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.38);
    keyLight.position.set(14, 18, 16);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -26;
    keyLight.shadow.camera.right = 26;
    keyLight.shadow.camera.top = 26;
    keyLight.shadow.camera.bottom = -26;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdce8f8, 0.45);
    fillLight.position.set(-16, 12, -14);
    this.scene.add(fillLight);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    // Build supermarket interior + character/cart rig
    this.storeScene = buildSupermarketScene(maxAniso, this.isSoftwareGl);
    this.scene.add(this.storeScene.group);

    this.shopper = buildShopperRig(maxAniso);
    this.shopper.root.position.set(this.playerX, 0, this.playerZ);
    this.shopper.root.rotation.y = this.heading;
    this.scene.add(this.shopper.root);

    // Pre-compile shaders on hardware GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.bindEvents();

    // Signal ready and kick off loop
    this.lastTs = performance.now();
    this.callbacks.onPhaseReady();
    this.pushMapState(true);
    this.scheduleNextFrame();
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: true });
    dom.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.isDragging = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    // Do not intercept typing inside search input
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.callbacks.onPauseToggle();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    if (!this.keys.has(code) && (code === 'KeyE' || code === 'Space')) {
      this.audio.unlock();
      this.triggerInteract();
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    this.isDragging = true;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.renderer.domElement.style.cursor = 'grabbing';
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDragging || this.phase !== 'playing') return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;

    this.camYawOffset -= dx * 0.006;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0045, 0.14, 0.88);
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.renderer.domElement.style.cursor = 'grab';

    // Treat short tap/click as shelf product selection if close
    const moved = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (moved < 6 && this.phase === 'playing') {
      this.tryClickPickProduct(e.clientX, e.clientY);
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.004, 2.8, 7.6);
  };

  private tryClickPickProduct(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);

    // Check only active visible shelf front meshes within generous reach
    let bestSlot: ActiveShelfSlot | null = null;
    let bestDist = Infinity;

    for (const slot of this.storeScene.shelfSlots) {
      if (slot.remainingStock <= 0) continue;
      const distPlayer = Math.hypot(slot.x - this.playerX, slot.z - this.playerZ);
      if (distPlayer > 3.6) continue;
      const hits = this.raycaster.intersectObjects(slot.meshes, true);
      if (hits.length > 0 && hits[0].distance < bestDist) {
        bestDist = hits[0].distance;
        bestSlot = slot;
      }
    }

    if (bestSlot && !this.pickupAnim) {
      this.startPickupAnimation(bestSlot);
    }
  }

  public setPhase(next: GamePhase) {
    this.phase = next;
    if (next !== 'playing') {
      this.keys.clear();
      this.isDragging = false;
    } else {
      this.audio.unlock();
    }
  }

  public teleportToEntrance() {
    this.playerX = ENTRANCE_POS.x;
    this.playerZ = ENTRANCE_POS.z;
    this.heading = ENTRANCE_POS.heading;
    this.speed = 0;
    this.turnRate = 0;
    this.camYawOffset = 0;
    this.shopper.root.position.set(this.playerX, 0, this.playerZ);
    this.shopper.root.rotation.y = this.heading;
    this.audio.playUiClick();
    this.recomputeNavRoute();
    this.pushMapState(true);
  }

  public setNavTarget(target: NavTarget | null) {
    this.navTarget = target;
    if (target) {
      this.audio.playUiClick();
      this.recomputeNavRoute();
    } else {
      this.navRoute = [];
      this.storeScene.updateNavHighlight(null, [], null);
    }
    this.pushMapState(true);
  }

  public locateAisle(aisleId: number) {
    const aisle = AISLES.find((a) => a.id === aisleId);
    if (!aisle) return;
    this.setNavTarget({
      type: 'aisle',
      aisleId: aisle.id,
      label: `Aisle ${aisle.id}: ${aisle.name}`,
      x: aisle.corridorX,
      z: -2.0,
    });
  }

  public locateProduct(productId: string) {
    const product = PRODUCT_MAP[productId];
    if (!product) return;
    const slot = this.storeScene.shelfSlots.find((s) => s.productId === productId);
    if (!slot) {
      this.locateAisle(product.aisleId);
      return;
    }
    this.setNavTarget({
      type: 'product',
      aisleId: product.aisleId,
      productId: product.id,
      label: product.name,
      x: slot.standX,
      z: slot.standZ,
    });
  }

  public locateCheckout() {
    const lane = CHECKOUT_LANES[2];
    this.setNavTarget({
      type: 'checkout',
      label: 'Checkout Lanes',
      x: lane.x + 1.4,
      z: lane.z + 2.8,
    });
  }

  private recomputeNavRoute() {
    if (!this.navTarget) {
      this.navRoute = [];
      this.storeScene.updateNavHighlight(null, [], null);
      return;
    }
    this.navRoute = computeStoreRoute(
      this.playerX,
      this.playerZ,
      this.navTarget.x,
      this.navTarget.z,
    );
    this.storeScene.updateNavHighlight(
      this.navTarget.aisleId ?? null,
      this.navRoute,
      { x: this.navTarget.x, z: this.navTarget.z },
    );
  }

  public syncCartItems(items: CartItem[]) {
    this.cartItems = items;
    this.shopper.syncBasketItems(items, this.storeScene.productFactory);

    // Sync shelf stock visuals so removing items from cart puts them back on the shelf!
    const counts = new Map<string, number>();
    for (const item of items) {
      counts.set(item.productId, (counts.get(item.productId) || 0) + item.quantity);
    }
    for (const [productId, def] of Object.entries(PRODUCT_MAP)) {
      const taken = counts.get(productId) || 0;
      this.storeScene.updateStockVisual(productId, Math.max(0, def.initialStock - taken));
    }
  }

  public resetStore() {
    this.cartItems = [];
    this.pickupAnim = null;
    this.shopper.syncBasketItems([], this.storeScene.productFactory);
    this.storeScene.resetAllStock();
    this.setNavTarget(null);
    this.teleportToEntrance();
  }

  public triggerInteract() {
    if (this.phase !== 'playing' || this.pickupAnim) return;

    if (this.currentPrompt?.type === 'checkout') {
      this.audio.playCheckoutChime();
      this.callbacks.onCheckoutTrigger();
      return;
    }

    if (this.nearestSlot && this.nearestSlot.remainingStock > 0) {
      this.startPickupAnimation(this.nearestSlot);
    }
  }

  private startPickupAnimation(slot: ActiveShelfSlot) {
    const product = PRODUCT_MAP[slot.productId];
    if (!product) return;

    // Determine whether shelf is to the shopper's local left or right
    const dx = slot.x - this.playerX;
    const dz = slot.z - this.playerZ;
    const rightX = -Math.cos(this.heading);
    const rightZ = Math.sin(this.heading);
    const dotRight = dx * rightX + dz * rightZ;
    const pickSide = dotRight >= 0 ? 1 : -1;

    // Visually hide the frontmost shelf item right away as it leaps into the hand
    const idxToHide = Math.max(0, slot.remainingStock - 1);
    const targetMesh = slot.meshes[idxToHide];
    const startPos = new THREE.Vector3(slot.x, slot.surfaceY + 0.08, slot.z);
    if (targetMesh) {
      targetMesh.getWorldPosition(startPos);
      targetMesh.visible = false;
    }

    const flyingMesh = this.storeScene.productFactory.buildProductMesh(product);
    flyingMesh.position.copy(startPos);
    this.scene.add(flyingMesh);

    this.audio.playPickup();

    this.pickupAnim = {
      productId: slot.productId,
      slot,
      flyingMesh,
      startPos,
      progress: 0,
      duration: 0.72,
      droppedSoundPlayed: false,
      pickSide,
    };
  }

  private resolveCollisions(nx: number, nz: number): { x: number; z: number } {
    const radius = 0.56;
    let x = THREE.MathUtils.clamp(nx, STORE_BOUNDS.minX + radius + 0.15, STORE_BOUNDS.maxX - radius - 0.15);
    let z = THREE.MathUtils.clamp(nz, STORE_BOUNDS.minZ + radius + 0.15, STORE_BOUNDS.maxZ - radius - 0.5);

    for (const box of this.colliders) {
      const closestX = THREE.MathUtils.clamp(x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(z, box.minZ, box.maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          // Inside box edge fallback — push along shallowest axis
          const dl = Math.abs(x - box.minX);
          const dr = Math.abs(box.maxX - x);
          const dt = Math.abs(z - box.minZ);
          const db = Math.abs(box.maxZ - z);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) x = box.minX - radius;
          else if (m === dr) x = box.maxX + radius;
          else if (m === dt) z = box.minZ - radius;
          else z = box.maxZ + radius;
        }
      }
    }

    return { x, z };
  }

  private updateProximityPrompt() {
    // Check if near any checkout lane first
    let nearCheckout = false;
    for (const lane of CHECKOUT_LANES) {
      const d = Math.hypot(this.playerX - lane.x, this.playerZ - (lane.z + 2.4));
      if (d < 2.2) {
        nearCheckout = true;
        break;
      }
    }

    if (nearCheckout && this.cartItems.length > 0) {
      this.nearestSlot = null;
      this.storeScene.highlightRing.visible = false;
      const next: ShelfInteractPrompt = {
        type: 'checkout',
        name: 'Checkout Counter',
        actionText: 'Press E to checkout',
      };
      if (this.currentPrompt?.type !== 'checkout') {
        this.currentPrompt = next;
        this.callbacks.onPromptChange(next);
      }
      return;
    }

    // Find closest stocked shelf product within 2.55m
    let best: ActiveShelfSlot | null = null;
    let bestScore = Infinity;

    for (const slot of this.storeScene.shelfSlots) {
      if (slot.remainingStock <= 0) continue;
      const dist = Math.hypot(slot.x - this.playerX, slot.z - this.playerZ);
      if (dist > 2.55) continue;

      // Favor items on the side of the aisle we're inside
      const sideCheck = (this.playerX - slot.x) * slot.facingX;
      if (sideCheck < -0.15) continue; // Ignore back side behind gondola spine

      if (dist < bestScore) {
        bestScore = dist;
        best = slot;
      }
    }

    this.nearestSlot = best;

    if (best) {
      const def = PRODUCT_MAP[best.productId];
      this.storeScene.highlightRing.visible = true;
      this.storeScene.highlightRing.position.set(
        best.x + best.facingX * 0.26,
        best.surfaceY + 0.14,
        best.z,
      );
      this.storeScene.highlightRing.rotation.y = Math.PI / 2;
      const s = 1 + Math.sin(this.elapsed * 4.5) * 0.08;
      this.storeScene.highlightRing.scale.setScalar(s);

      if (
        this.currentPrompt?.productId !== best.productId ||
        this.currentPrompt?.remainingStock !== best.remainingStock
      ) {
        this.currentPrompt = {
          type: 'product',
          productId: def.id,
          aisleId: def.aisleId,
          name: def.name,
          brand: def.brand,
          unit: def.unit,
          price: def.price,
          remainingStock: best.remainingStock,
          actionText: 'Press E to pick up',
        };
        this.callbacks.onPromptChange(this.currentPrompt);
      }
    } else {
      this.storeScene.highlightRing.visible = false;
      if (this.currentPrompt !== null) {
        this.currentPrompt = null;
        this.callbacks.onPromptChange(null);
      }
    }
  }

  private pushMapState(force = false) {
    const now = performance.now();
    if (!force && now - this.lastMapPush < 110) return;
    this.lastMapPush = now;

    const nearCheckout = CHECKOUT_LANES.some(
      (lane) => Math.hypot(this.playerX - lane.x, this.playerZ - (lane.z + 2.4)) < 2.2,
    );

    this.callbacks.onMapUpdate({
      x: this.playerX,
      z: this.playerZ,
      heading: this.heading,
      currentAisleId: getAisleIdAtPosition(this.playerX, this.playerZ),
      route: this.navRoute,
      nearCheckout,
    });
  }

  private stepSimulation(dt: number, nowMs: number) {
    this.elapsed += dt;

    // Gentle floating rotation on navigation waypoint beacon
    if (this.storeScene.navBeacon.visible) {
      this.storeScene.navBeacon.rotation.y += dt * 1.8;
      this.storeScene.navBeacon.position.y = Math.sin(this.elapsed * 3.0) * 0.14;
    }

    // Automatic sliding glass doors proximity check
    const entNear = Math.hypot(this.playerX - 11.5, this.playerZ - 17.6) < 4.0;
    const extNear = Math.hypot(this.playerX + 11.5, this.playerZ - 17.6) < 4.0;
    if (entNear && !this.wasEntranceNear) this.audio.playDoorWhoosh();
    if (extNear && !this.wasExitNear) this.audio.playDoorWhoosh();
    this.wasEntranceNear = entNear;
    this.wasExitNear = extNear;

    this.entranceOpen = THREE.MathUtils.damp(this.entranceOpen, entNear ? 1.55 : 0, 6, dt);
    this.exitOpen = THREE.MathUtils.damp(this.exitOpen, extNear ? 1.55 : 0, 6, dt);
    this.storeScene.entranceDoorLeft.position.x = 10.52 - this.entranceOpen;
    this.storeScene.entranceDoorRight.position.x = 12.48 + this.entranceOpen;
    this.storeScene.exitDoorLeft.position.x = -12.48 - this.exitOpen;
    this.storeScene.exitDoorRight.position.x = -10.52 + this.exitOpen;

    // Welcome / Pause / Checkout cinematic gentle camera pan inside FreshMart
    if (this.phase !== 'playing') {
      const t = this.elapsed * 0.16;
      const desiredX = Math.sin(t) * 10.5 + 1.5;
      const desiredZ = 13.8 + Math.cos(t * 0.8) * 1.8;
      this.smoothCamPos.lerp(_v1.set(desiredX, 4.1, desiredZ), 1 - Math.exp(-3 * dt));
      this.smoothLookTarget.lerp(_v2.set(Math.sin(t * 0.7) * 4, 2.0, -3.5), 1 - Math.exp(-3 * dt));
      this.camera.position.copy(this.smoothCamPos);
      this.camera.lookAt(this.smoothLookTarget);
      this.shopper.updateAnimation({
        dt,
        time: this.elapsed,
        speed: 0,
        turnRate: 0,
        pickingPhase: 0,
        pickSide: 1,
        wheelSpin: this.wheelSpin,
      });
      return;
    }

    // Active player controls (WASD / Arrow keys)
    const forward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const turn =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);

    // Pause slightly while picking up product for grounded feel
    const moveLock = this.pickupAnim && this.pickupAnim.progress < 0.65 ? 0.18 : 1.0;

    const targetSpeed = (forward > 0 ? 4.4 : forward < 0 ? -2.7 : 0) * moveLock;
    const targetTurnRate = turn * 2.15 * moveLock;

    this.speed = THREE.MathUtils.damp(this.speed, targetSpeed, 10, dt);
    this.turnRate = THREE.MathUtils.damp(this.turnRate, targetTurnRate, 11, dt);

    this.heading += this.turnRate * dt;

    // Gentle auto-recenter camera yaw behind shopper while walking forward (when not dragging)
    if (!this.isDragging && forward !== 0) {
      this.camYawOffset = THREE.MathUtils.damp(this.camYawOffset, 0, 2.2, dt);
    }

    const moveDist = this.speed * dt;
    const rawX = this.playerX + Math.sin(this.heading) * moveDist;
    const rawZ = this.playerZ + Math.cos(this.heading) * moveDist;
    const resolved = this.resolveCollisions(rawX, rawZ);

    const actualDist = Math.hypot(resolved.x - this.playerX, resolved.z - this.playerZ);
    this.playerX = resolved.x;
    this.playerZ = resolved.z;

    // Rotate cart wheels proportional to real traveled distance
    const wheelRadius = 0.062;
    this.wheelSpin += (actualDist / wheelRadius) * (this.speed >= 0 ? 1 : -1);

    // Footstep Web Audio synth
    if (actualDist > 0.008) {
      this.audio.playFootstep(nowMs, Math.abs(this.speed) / 3.2);
    }

    // Apply position & facing to shopper root
    this.shopper.root.position.set(this.playerX, 0, this.playerZ);
    this.shopper.root.rotation.y = this.heading;

    // Update picking & cart drop animation
    let pickPhase = 0;
    let pickSide = 1;
    if (this.pickupAnim) {
      this.pickupAnim.progress += dt / this.pickupAnim.duration;
      pickPhase = Math.min(1, this.pickupAnim.progress);
      pickSide = this.pickupAnim.pickSide;

      // Basket world target position (above cart interior)
      _v3.set(0, 0.92, 0.96);
      this.shopper.root.localToWorld(_v3);

      // Arc trajectory from shelf to shopping cart
      const t = pickPhase;
      this.pickupAnim.flyingMesh.position.lerpVectors(this.pickupAnim.startPos, _v3, t);
      this.pickupAnim.flyingMesh.position.y += Math.sin(t * Math.PI) * 0.42;
      this.pickupAnim.flyingMesh.rotation.y += dt * 4.2;

      if (t >= 0.72 && !this.pickupAnim.droppedSoundPlayed) {
        this.pickupAnim.droppedSoundPlayed = true;
        this.audio.playDropInCart();
      }

      if (this.pickupAnim.progress >= 1) {
        const pickedId = this.pickupAnim.productId;
        this.scene.remove(this.pickupAnim.flyingMesh);
        this.pickupAnim = null;
        this.callbacks.onPickProduct(pickedId);
      }
    }

    this.shopper.updateAnimation({
      dt,
      time: this.elapsed,
      speed: this.speed,
      turnRate: this.turnRate,
      pickingPhase: pickPhase,
      pickSide,
      wheelSpin: this.wheelSpin,
    });

    // Clear nav target automatically upon arrival
    if (this.navTarget) {
      const distGoal = Math.hypot(
        this.playerX - this.navTarget.x,
        this.playerZ - this.navTarget.z,
      );
      if (distGoal < 2.2) {
        this.setNavTarget(null);
      } else if (nowMs - this.lastRouteRecalc > 600) {
        this.lastRouteRecalc = nowMs;
        this.recomputeNavRoute();
      }
    }

    // Update shelf proximity prompt
    this.updateProximityPrompt();

    // Third-person smooth damped camera clamped neatly inside store interior
    const camYaw = this.heading + Math.PI + this.camYawOffset;
    const horizDist = this.camDist * Math.cos(this.camPitch);
    const desiredCamX = this.playerX + Math.sin(camYaw) * horizDist;
    const desiredCamZ = this.playerZ + Math.cos(camYaw) * horizDist;
    const desiredCamY = THREE.MathUtils.clamp(
      1.6 + this.camDist * Math.sin(this.camPitch),
      1.45,
      STORE_BOUNDS.ceilingY - 0.85,
    );

    _v1.set(
      THREE.MathUtils.clamp(desiredCamX, STORE_BOUNDS.minX + 0.85, STORE_BOUNDS.maxX - 0.85),
      desiredCamY,
      THREE.MathUtils.clamp(desiredCamZ, STORE_BOUNDS.minZ + 0.85, STORE_BOUNDS.maxZ - 0.85),
    );
    _v2.set(
      this.playerX + Math.sin(this.heading) * 1.4,
      1.35,
      this.playerZ + Math.cos(this.heading) * 1.4,
    );

    const dampFactor = 1 - Math.exp(-8.5 * dt);
    this.smoothCamPos.lerp(_v1, dampFactor);
    this.smoothLookTarget.lerp(_v2, dampFactor);
    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookTarget);

    this.pushMapState(false);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTs) / 1000;
    this.lastTs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.stepSimulation(dt, now);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    if (this.pickupAnim) {
      this.scene.remove(this.pickupAnim.flyingMesh);
    }
    this.storeScene.dispose();
    this.shopper.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
