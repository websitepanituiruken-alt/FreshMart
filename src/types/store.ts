export type GamePhase = 'loading' | 'welcome' | 'playing' | 'paused' | 'checkout';

export type FixtureTheme =
  | 'produce'
  | 'dairy'
  | 'bakery'
  | 'snacks'
  | 'beverages'
  | 'frozen'
  | 'personal'
  | 'household'
  | 'electronics'
  | 'grains';

export type ProductShape =
  | 'box'
  | 'tall_box'
  | 'bottle'
  | 'wide_bottle'
  | 'jug'
  | 'can'
  | 'jar'
  | 'bag'
  | 'pouch'
  | 'carton'
  | 'tub'
  | 'tray'
  | 'loaf'
  | 'croissant_pack'
  | 'apple_cluster'
  | 'banana_bunch'
  | 'orange_cluster'
  | 'broccoli'
  | 'tomato_cluster'
  | 'spray'
  | 'headphones'
  | 'electronics_box'
  | 'laptop_box'
  | 'speaker'
  | 'tablet_box';

export interface AisleDefinition {
  id: number;
  name: string;
  shortName: string;
  tagline: string;
  accentColor: string;
  signBg: string;
  fixtureTheme: FixtureTheme;
  /** X coordinate of aisle center corridor */
  corridorX: number;
  /** Subcategories shown on overhead sign */
  keywords: string[];
}

export interface ProductDefinition {
  id: string;
  aisleId: number;
  name: string;
  brand: string;
  unit: string;
  price: number;
  shape: ProductShape;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  labelInk: string;
  description: string;
  initialStock: number;
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface NavTarget {
  type: 'aisle' | 'product' | 'checkout' | 'entrance';
  aisleId?: number;
  productId?: string;
  label: string;
  x: number;
  z: number;
}

export interface ShelfInteractPrompt {
  type: 'product' | 'checkout';
  productId?: string;
  aisleId?: number;
  name: string;
  brand?: string;
  unit?: string;
  price?: number;
  remainingStock?: number;
  actionText: string;
}

export interface PlayerMapState {
  x: number;
  z: number;
  heading: number;
  currentAisleId: number | null;
  route: Array<{ x: number; z: number }>;
  nearCheckout: boolean;
}

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}
