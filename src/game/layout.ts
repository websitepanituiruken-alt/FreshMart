import { AISLES, PRODUCTS } from '../data/catalog';
import type { AABB } from '../types/store';

export const STORE_BOUNDS = {
  minX: -22.5,
  maxX: 22.5,
  minZ: -17.5,
  maxZ: 19.5,
  ceilingY: 6.6,
};

/** Gondola layout: double-sided shelving racks separating the 10 aisles */
export const GONDOLA_Z_MIN = -10.5;
export const GONDOLA_Z_MAX = 4.5;
export const GONDOLA_LENGTH = GONDOLA_Z_MAX - GONDOLA_Z_MIN; // 15m
export const GONDOLA_CENTER_Z = (GONDOLA_Z_MIN + GONDOLA_Z_MAX) / 2; // -3.0
export const GONDOLA_DEPTH = 1.1; // Total double-sided thickness
export const WALL_RACK_DEPTH = 0.65;

/** X centers of double-sided racks between adjacent aisles */
export const INNER_RACK_XS = [-16, -12, -8, -4, 0, 4, 8, 12, 16];
export const LEFT_WALL_RACK_X = -20.4; // Inner face faces Aisle 1 (-18)
export const RIGHT_WALL_RACK_X = 20.4; // Inner face faces Aisle 10 (+18)

/** Store front navigation zones */
export const FRONT_CONCOURSE_Z = 7.4;
export const BACK_CONCOURSE_Z = -13.6;

export const ENTRANCE_POS = { x: 11.5, z: 16.0, heading: Math.PI }; // Facing -Z into store
export const EXIT_POS = { x: -11.5, z: 17.6 };

export const CHECKOUT_LANES = [
  { id: 1, x: -15.5, z: 12.2 },
  { id: 2, x: -11.2, z: 12.2 },
  { id: 3, x: -6.9, z: 12.2 },
  { id: 4, x: -2.6, z: 12.2 },
  { id: 5, x: 1.7, z: 12.2 },
];

export const CHECKOUT_WIDTH = 1.5;
export const CHECKOUT_LENGTH = 3.6;

export interface ShelfSlot {
  productId: string;
  aisleId: number;
  /** World position of the center front of the product slot */
  x: number;
  y: number;
  z: number;
  /** Normal direction facing out into the aisle corridor (+1 = facing right/+X, -1 = facing left/-X) */
  facingX: number;
  /** Stand position where player reaches the product */
  standX: number;
  standZ: number;
  /** Shelf board Y surface where product sits bottom-center */
  surfaceY: number;
}

/** Shelf board Y heights (flush bottom-center placement) */
export const SHELF_LEVELS = [0.38, 0.88, 1.36, 1.82];

/**
 * Generates exact shelf slot placement for all 50 products across the 10 aisles.
 * Each aisle has 5 unique products arranged nicely along the main shelving bays
 * on BOTH sides (so both left and right shelves feel rich and stocked!).
 */
export function buildShelfSlots(): ShelfSlot[] {
  const slots: ShelfSlot[] = [];
  const bayZs = [-8.2, -5.6, -3.0, -0.4, 2.2]; // 5 balanced positions along 15m gondola

  for (const aisle of AISLES) {
    const aisleProducts = PRODUCTS.filter((p) => p.aisleId === aisle.id);

    // Exact inner edges of left & right shelf boards facing this aisle corridor
    const leftBoardOuterX =
      aisle.id === 1
        ? LEFT_WALL_RACK_X + WALL_RACK_DEPTH / 2
        : aisle.corridorX - 2 + GONDOLA_DEPTH / 2;
    const rightBoardOuterX =
      aisle.id === 10
        ? RIGHT_WALL_RACK_X - WALL_RACK_DEPTH / 2
        : aisle.corridorX + 2 - GONDOLA_DEPTH / 2;

    // Place front row slightly inset from the price rail lip so nothing overhangs
    const leftEdgeX = leftBoardOuterX - 0.14;
    const rightEdgeX = rightBoardOuterX + 0.14;

    aisleProducts.forEach((product, idx) => {
      const z = bayZs[idx % bayZs.length];
      // Alternate left/right primary pickable slot while keeping comfortable eye-level shelves (0.88m / 1.36m)
      const levelIdx = idx % 2 === 0 ? 1 : 2;
      const surfaceY = SHELF_LEVELS[levelIdx];

      // Put products on both sides for rich fullness, primary slot on alternating side so aisle feels balanced
      const primaryLeft = idx % 2 === 0;

      // Primary side
      slots.push({
        productId: product.id,
        aisleId: aisle.id,
        x: primaryLeft ? leftEdgeX : rightEdgeX,
        y: surfaceY,
        z,
        facingX: primaryLeft ? 1 : -1,
        standX: aisle.corridorX + (primaryLeft ? -0.45 : 0.45),
        standZ: z,
        surfaceY,
      });

      // Mirror side (offset z so aisle is lush and symmetrical with stock on both walls)
      const mirrorZ = bayZs[(idx + 2) % bayZs.length];
      const mirrorSurfaceY = SHELF_LEVELS[primaryLeft ? 2 : 1];
      slots.push({
        productId: product.id,
        aisleId: aisle.id,
        x: primaryLeft ? rightEdgeX : leftEdgeX,
        y: mirrorSurfaceY,
        z: mirrorZ,
        facingX: primaryLeft ? -1 : 1,
        standX: aisle.corridorX + (primaryLeft ? 0.45 : -0.45),
        standZ: mirrorZ,
        surfaceY: mirrorSurfaceY,
      });
    });
  }

  return slots;
}

/** Static AABB collision boxes built directly from architectural layout coordinates */
export function buildStoreColliders(): AABB[] {
  const colliders: AABB[] = [];

  // Inner double-sided gondolas
  for (const rx of INNER_RACK_XS) {
    colliders.push({
      minX: rx - GONDOLA_DEPTH / 2 - 0.08,
      maxX: rx + GONDOLA_DEPTH / 2 + 0.08,
      minZ: GONDOLA_Z_MIN - 0.55,
      maxZ: GONDOLA_Z_MAX + 0.55,
      label: 'gondola',
    });
  }

  // Left & Right wall racks
  colliders.push({
    minX: STORE_BOUNDS.minX,
    maxX: LEFT_WALL_RACK_X + WALL_RACK_DEPTH / 2 + 0.1,
    minZ: GONDOLA_Z_MIN - 0.5,
    maxZ: GONDOLA_Z_MAX + 0.5,
    label: 'wall_rack_left',
  });
  colliders.push({
    minX: RIGHT_WALL_RACK_X - WALL_RACK_DEPTH / 2 - 0.1,
    maxX: STORE_BOUNDS.maxX,
    minZ: GONDOLA_Z_MIN - 0.5,
    maxZ: GONDOLA_Z_MAX + 0.5,
    label: 'wall_rack_right',
  });

  // Back wall perimeter display counters (shallow refrigerated backdrop)
  colliders.push({
    minX: -22.5,
    maxX: 22.5,
    minZ: -17.5,
    maxZ: -15.6,
    label: 'back_wall_displays',
  });

  // Checkout lanes
  for (const lane of CHECKOUT_LANES) {
    colliders.push({
      minX: lane.x - CHECKOUT_WIDTH / 2,
      maxX: lane.x + CHECKOUT_WIDTH / 2,
      minZ: lane.z - CHECKOUT_LENGTH / 2,
      maxZ: lane.z + CHECKOUT_LENGTH / 2,
      label: `checkout_${lane.id}`,
    });
  }

  // Cart corral near entrance right side
  colliders.push({
    minX: 15.2,
    maxX: 21.8,
    minZ: 14.2,
    maxZ: 18.8,
    label: 'cart_corral',
  });

  // Welcome promo island table near entrance
  colliders.push({
    minX: 6.4,
    maxX: 9.0,
    minZ: 10.6,
    maxZ: 12.2,
    label: 'promo_display',
  });

  return colliders;
}

/**
 * Generates clean floor-routed waypoints from player (px, pz) to target (tx, tz)
 * steering smoothly through the front or back concourse so paths never clip through shelves.
 */
export function computeStoreRoute(
  px: number,
  pz: number,
  tx: number,
  tz: number,
): Array<{ x: number; z: number }> {
  const insideAislesFrom = pz > GONDOLA_Z_MIN - 0.8 && pz < GONDOLA_Z_MAX + 0.8;
  const insideAislesTo = tz > GONDOLA_Z_MIN - 0.8 && tz < GONDOLA_Z_MAX + 0.8;

  const snapCorridorX = (x: number) => {
    let best = AISLES[0].corridorX;
    let bestD = Infinity;
    for (const a of AISLES) {
      const d = Math.abs(x - a.corridorX);
      if (d < bestD) {
        bestD = d;
        best = a.corridorX;
      }
    }
    return best;
  };

  const fromCorr = snapCorridorX(px);
  const toCorr = snapCorridorX(tx);
  const pts: Array<{ x: number; z: number }> = [{ x: px, z: pz }];

  // Same aisle corridor directly
  if (insideAislesFrom && insideAislesTo && Math.abs(fromCorr - toCorr) < 1.2) {
    pts.push({ x: tx, z: tz });
    return pts;
  }

  // Decide front vs back concourse based on shortest Manhattan path
  const frontCost =
    Math.abs(pz - FRONT_CONCOURSE_Z) + Math.abs(tz - FRONT_CONCOURSE_Z);
  const backCost =
    Math.abs(pz - BACK_CONCOURSE_Z) + Math.abs(tz - BACK_CONCOURSE_Z);
  const useFront = tz > GONDOLA_Z_MAX + 0.2 || frontCost <= backCost;
  const concourseZ = useFront ? FRONT_CONCOURSE_Z : BACK_CONCOURSE_Z;

  if (insideAislesFrom) {
    pts.push({ x: fromCorr, z: concourseZ });
  } else if (
    (pz > GONDOLA_Z_MAX && !useFront) ||
    (pz < GONDOLA_Z_MIN && useFront)
  ) {
    pts.push({ x: fromCorr, z: pz > GONDOLA_Z_MAX ? FRONT_CONCOURSE_Z : BACK_CONCOURSE_Z });
    pts.push({ x: fromCorr, z: concourseZ });
  } else {
    pts.push({ x: px, z: concourseZ });
  }

  if (insideAislesTo) {
    pts.push({ x: toCorr, z: concourseZ });
    pts.push({ x: tx, z: tz });
  } else {
    pts.push({ x: tx, z: concourseZ });
    pts.push({ x: tx, z: tz });
  }

  // Deduplicate adjacent close points
  const cleaned: Array<{ x: number; z: number }> = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = cleaned[cleaned.length - 1];
    const curr = pts[i];
    if (Math.hypot(curr.x - prev.x, curr.z - prev.z) > 0.35) {
      cleaned.push(curr);
    }
  }
  return cleaned;
}

export function getAisleIdAtPosition(x: number, z: number): number | null {
  if (z < GONDOLA_Z_MIN - 0.8 || z > GONDOLA_Z_MAX + 1.0) {
    return null;
  }
  for (const aisle of AISLES) {
    if (Math.abs(x - aisle.corridorX) <= 1.95) {
      return aisle.id;
    }
  }
  return null;
}
