/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Pause,
  ShoppingCart,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AISLE_MAP, PRODUCT_MAP } from './data/catalog';
import { ENTRANCE_POS } from './game/layout';
import { SupermarketEngine } from './game/engine';
import type {
  CartItem,
  GamePhase,
  NavTarget,
  PlayerMapState,
  ShelfInteractPrompt,
} from './types/store';
import { WelcomeScreen } from './components/WelcomeScreen';
import { NavigationPanel } from './components/NavigationPanel';
import { ShoppingCartPanel } from './components/ShoppingCartPanel';
import { Minimap } from './components/Minimap';
import { CheckoutModal } from './components/CheckoutModal';
import { PauseModal } from './components/PauseModal';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SupermarketEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('loading');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(true);
  const [navOpen, setNavOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [prompt, setPrompt] = useState<ShelfInteractPrompt | null>(null);
  const [navTarget, setNavTarget] = useState<NavTarget | null>(null);
  const [mapState, setMapState] = useState<PlayerMapState>({
    x: ENTRANCE_POS.x,
    z: ENTRANCE_POS.z,
    heading: ENTRANCE_POS.heading,
    currentAisleId: null,
    route: [],
    nearCheckout: false,
  });

  // Refs so stable engine callbacks always access freshest state without re-mounting WebGL
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;

  const addProductToCart = useCallback((productId: string) => {
    const def = PRODUCT_MAP[productId];
    if (!def) return;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === productId);
      if (idx >= 0) {
        if (prev[idx].quantity >= def.initialStock) return prev;
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { productId, quantity: 1 }];
    });
  }, []);

  const decreaseProduct = useCallback((productId: string) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === productId);
      if (idx < 0) return prev;
      if (prev[idx].quantity <= 1) {
        return prev.filter((i) => i.productId !== productId);
      }
      const copy = [...prev];
      copy[idx] = { ...copy[idx], quantity: copy[idx].quantity - 1 };
      return copy;
    });
  }, []);

  const removeProduct = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    engineRef.current?.audio.playUiClick();
  }, []);

  // Mount isolated Three.js supermarket engine once
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new SupermarketEngine(container, {
      onPhaseReady: () => {
        setPhase((cur) => (cur === 'loading' ? 'welcome' : cur));
      },
      onPromptChange: (next) => {
        setPrompt(next);
      },
      onMapUpdate: (nextMap) => {
        setMapState(nextMap);
      },
      onPickProduct: (productId) => {
        addProductToCart(productId);
      },
      onCheckoutTrigger: () => {
        setPhase('checkout');
      },
      onPauseToggle: () => {
        setPhase((cur) => (cur === 'playing' ? 'paused' : cur === 'paused' ? 'playing' : cur));
      },
    });

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [addProductToCart]);

  // Keep engine phase synced
  useEffect(() => {
    engineRef.current?.setPhase(phase);
  }, [phase]);

  // Keep 3D cart basket items & shelf stock synced with React cart state
  useEffect(() => {
    engineRef.current?.syncCartItems(cart);
  }, [cart]);

  // Sync audio mute
  useEffect(() => {
    engineRef.current?.audio.setMuted(muted);
  }, [muted]);

  const handleStart = useCallback(() => {
    engineRef.current?.audio.unlock();
    engineRef.current?.audio.playUiClick();
    setPhase('playing');
  }, []);

  const handleLocateAisle = useCallback((aisleId: number) => {
    const aisle = AISLE_MAP[aisleId];
    if (!aisle) return;
    setNavTarget({
      type: 'aisle',
      aisleId,
      label: `Aisle ${aisleId}: ${aisle.name}`,
      x: aisle.corridorX,
      z: -2.0,
    });
    engineRef.current?.locateAisle(aisleId);
  }, []);

  const handleLocateProduct = useCallback((productId: string) => {
    const p = PRODUCT_MAP[productId];
    if (!p) return;
    setNavTarget({
      type: 'product',
      aisleId: p.aisleId,
      productId: p.id,
      label: p.name,
      x: AISLE_MAP[p.aisleId]?.corridorX ?? 0,
      z: -2.0,
    });
    engineRef.current?.locateProduct(productId);
  }, []);

  const handleLocateCheckout = useCallback(() => {
    setNavTarget({
      type: 'checkout',
      label: 'Checkout Lanes',
      x: -6.9,
      z: 14.8,
    });
    engineRef.current?.locateCheckout();
  }, []);

  const handleClearNav = useCallback(() => {
    setNavTarget(null);
    engineRef.current?.setNavTarget(null);
  }, []);

  const handleTeleportEntrance = useCallback(() => {
    engineRef.current?.teleportToEntrance();
  }, []);

  const handleCheckout = useCallback(() => {
    if (cart.length === 0) return;
    engineRef.current?.audio.playCheckoutChime();
    setPhase('checkout');
  }, [cart.length]);

  const handleNewTrip = useCallback(() => {
    setCart([]);
    setNavTarget(null);
    engineRef.current?.resetStore();
    setPhase('playing');
  }, []);

  const totalBill = useMemo(() => {
    let sum = 0;
    for (const item of cart) {
      const def = PRODUCT_MAP[item.productId];
      if (def) sum += def.price * item.quantity;
    }
    return sum * 1.05;
  }, [cart]);

  const totalItems = useMemo(
    () => cart.reduce((acc, i) => acc + i.quantity, 0),
    [cart],
  );

  const currentAisle = mapState.currentAisleId
    ? AISLE_MAP[mapState.currentAisleId]
    : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#17201d]">
      {/* Isolated full-bleed WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="3D Virtual Supermarket Viewport"
      />

      {/* Loading Indicator Overlay */}
      {phase === 'loading' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#15201c] text-white">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-400/30 border-t-emerald-400 animate-spin" />
          <p className="font-display text-sm font-semibold tracking-wide">
            Preparing FreshMart 3D aisles...
          </p>
        </div>
      )}

      {/* Welcome Screen over live 3D camera pan */}
      {phase === 'welcome' && <WelcomeScreen onStart={handleStart} />}

      {/* Playing HUD Overlay (pointer-events-none wrapper keeps center 3D viewport unobstructed!) */}
      {phase === 'playing' && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4">
          {/* Top Row: Minimal Brand/Aisle Badge (left) | Controls (right) */}
          <div className="flex items-start justify-between gap-4">
            {/* Top-Left Cluster */}
            <div className="flex flex-col items-start gap-2.5">
              <div
                className="pointer-events-auto flex items-center gap-3 px-3.5 py-2 rounded-lg border border-black/10 shadow-md"
                style={{ background: 'rgba(250, 249, 246, 0.94)' }}
              >
                <span className="font-display text-sm font-bold text-[#1A4D3E] whitespace-nowrap">
                  FreshMart
                </span>
                <span className="text-[#CBD5E1]" aria-hidden="true">|</span>
                <span className="text-xs font-medium text-[#182026] whitespace-nowrap">
                  {currentAisle
                    ? `Aisle ${currentAisle.id}: ${currentAisle.shortName}`
                    : mapState.nearCheckout
                      ? 'Checkout Area'
                      : 'Main Concourse'}
                </span>
                <span className="text-[#CBD5E1]" aria-hidden="true">|</span>
                <span className="inline-flex items-center gap-1 text-xs font-mono-nums font-bold text-[#1A4D3E] whitespace-nowrap">
                  <ShoppingCart className="w-3.5 h-3.5" />
                  {totalItems} · ${totalBill.toFixed(2)}
                </span>
              </div>

              <NavigationPanel
                open={navOpen}
                onToggleOpen={() => setNavOpen((v) => !v)}
                navTarget={navTarget}
                onLocateAisle={handleLocateAisle}
                onLocateProduct={handleLocateProduct}
                onLocateCheckout={handleLocateCheckout}
                onClearTarget={handleClearNav}
                onTeleportEntrance={handleTeleportEntrance}
                onQuickAdd={addProductToCart}
              />
            </div>

            {/* Top-Right Cluster: Quick Action Icons + Shopping Cart Panel */}
            <div className="flex flex-col items-end gap-2.5">
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  onClick={handleTeleportEntrance}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-black/10 text-xs font-semibold text-[#182026] shadow-md hover:bg-white cursor-pointer whitespace-nowrap shrink-0"
                  style={{ background: 'rgba(250, 249, 246, 0.94)' }}
                  title="Teleport to supermarket entrance"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#1A4D3E]" />
                  <span>Entrance</span>
                </button>
                <button
                  onClick={() => setMuted((m) => !m)}
                  className="p-2 rounded-lg border border-black/10 text-[#182026] shadow-md hover:bg-white cursor-pointer shrink-0"
                  style={{ background: 'rgba(250, 249, 246, 0.94)' }}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => setPhase('paused')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-black/10 text-xs font-semibold text-[#182026] shadow-md hover:bg-white cursor-pointer whitespace-nowrap shrink-0"
                  style={{ background: 'rgba(250, 249, 246, 0.94)' }}
                  aria-label="Pause shopping"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
              </div>

              <ShoppingCartPanel
                open={cartOpen}
                onToggleOpen={() => setCartOpen((v) => !v)}
                items={cart}
                onIncrease={addProductToCart}
                onDecrease={decreaseProduct}
                onRemove={removeProduct}
                onClear={clearCart}
                onCheckout={handleCheckout}
              />
            </div>
          </div>

          {/* Center-Bottom Interaction Prompt + Bottom-Left Minimap */}
          <div className="flex items-end justify-between gap-4">
            <Minimap
              mapState={mapState}
              navTarget={navTarget}
              onSelectAisle={handleLocateAisle}
            />

            {/* Shelf / Checkout Interaction Prompt */}
            {prompt && (
              <div className="pointer-events-auto mb-2 flex flex-col items-center">
                <button
                  onClick={() => engineRef.current?.triggerInteract()}
                  className="flex items-center gap-3 px-4 py-2.5 rounded-lg bg-[#162620] text-white border border-emerald-400/40 shadow-xl hover:bg-[#1E332B] transition-colors cursor-pointer"
                >
                  <span className="px-2 py-0.5 rounded bg-[#22A06B] text-white font-mono-nums text-xs font-bold">
                    E
                  </span>
                  <div className="text-left">
                    <p className="text-xs font-bold leading-tight">
                      {prompt.actionText}
                    </p>
                    <p className="text-[11px] text-white/75 font-mono-nums">
                      {prompt.name}
                      {prompt.price !== undefined
                        ? ` · $${prompt.price.toFixed(2)}`
                        : ''}
                      {prompt.remainingStock !== undefined
                        ? ` · ${prompt.remainingStock} left`
                        : ''}
                    </p>
                  </div>
                </button>
              </div>
            )}

            {/* Quiet Controls Hint (Bottom Right) */}
            <div
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-black/8 text-[11px] text-[#3F4A54]"
              style={{ background: 'rgba(250, 249, 246, 0.88)' }}
            >
              <span>WASD Walk</span>
              <span aria-hidden="true">·</span>
              <span>Drag Look</span>
              <span aria-hidden="true">·</span>
              <span>E / Space Pick Up</span>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <PauseModal
          onResume={() => setPhase('playing')}
          onTeleportEntrance={handleTeleportEntrance}
          onRestart={handleNewTrip}
        />
      )}

      {/* Checkout Receipt Modal */}
      {phase === 'checkout' && (
        <CheckoutModal
          items={cart}
          onContinueShopping={() => setPhase('playing')}
          onNewTrip={handleNewTrip}
        />
      )}
    </div>
  );
}
