/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  MapPin,
  Pause,
  ScanBarcode,
  ShoppingCart,
  User,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { AISLE_MAP, PRODUCT_MAP } from './data/catalog';
import { ENTRANCE_POS } from './game/layout';
import { SupermarketEngine } from './game/engine';
import type {
  CameraMode,
  CartItem,
  CheckoutScanStatus,
  GamePhase,
  NavTarget,
  PlayerMapState,
  ReceiptRecord,
  ShelfInteractPrompt,
  WalletTransaction,
} from './types/store';
import { WelcomeScreen } from './components/WelcomeScreen';
import { NavigationPanel } from './components/NavigationPanel';
import { ShoppingCartPanel } from './components/ShoppingCartPanel';
import { Minimap } from './components/Minimap';
import { CheckoutModal } from './components/CheckoutModal';
import { PauseModal } from './components/PauseModal';
import { ItemBubble } from './components/ItemBubble';
import { WalletModal } from './components/WalletModal';

const WALLET_STORAGE_KEY = 'freshmart_wallet_v1';
const DEFAULT_WALLET_BALANCE = 150;

function loadInitialWallet(): { balance: number; transactions: WalletTransaction[] } {
  try {
    const raw = window.localStorage.getItem(WALLET_STORAGE_KEY);
    if (!raw) return { balance: DEFAULT_WALLET_BALANCE, transactions: [] };
    const parsed = JSON.parse(raw) as {
      balance?: number;
      transactions?: WalletTransaction[];
    };
    const balance =
      typeof parsed.balance === 'number' && Number.isFinite(parsed.balance) && parsed.balance >= 0
        ? Math.round(parsed.balance * 100) / 100
        : DEFAULT_WALLET_BALANCE;
    const transactions = Array.isArray(parsed.transactions) ? parsed.transactions.slice(0, 15) : [];
    return { balance, transactions };
  } catch {
    return { balance: DEFAULT_WALLET_BALANCE, transactions: [] };
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SupermarketEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('loading');
  const [cameraMode, setCameraMode] = useState<CameraMode>('third_person');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(true);
  const [navOpen, setNavOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [wallet, setWallet] = useState<{ balance: number; transactions: WalletTransaction[] }>(
    loadInitialWallet,
  );
  const [activeReceipt, setActiveReceipt] = useState<ReceiptRecord | null>(null);
  const [prompt, setPrompt] = useState<ShelfInteractPrompt | null>(null);
  const [navTarget, setNavTarget] = useState<NavTarget | null>(null);
  const [scanStatus, setScanStatus] = useState<CheckoutScanStatus>({
    active: false,
    currentName: '',
    scannedCount: 0,
    totalCount: 0,
  });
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
      onBubbleAnchor: (x, y, visible) => {
        const el = bubbleRef.current;
        if (!el) return;
        if (visible) {
          el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
          el.style.opacity = '1';
        } else {
          el.style.opacity = '0';
        }
      },
      onMapUpdate: (nextMap) => {
        setMapState(nextMap);
      },
      onPickProduct: (productId) => {
        addProductToCart(productId);
      },
      onCameraModeChange: (mode) => {
        setCameraMode(mode);
      },
      onCheckoutScanChange: (status) => {
        setScanStatus(status);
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

  // Persist wallet balance and history in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(wallet));
    } catch {
      // Ignore storage quota errors
    }
  }, [wallet]);

  // Keep engine phase synced (pause movement when wallet modal is open)
  useEffect(() => {
    engineRef.current?.setPhase(walletOpen && phase === 'playing' ? 'paused' : phase);
  }, [phase, walletOpen]);

  // Keep 3D cart basket items & shelf stock synced with React cart state
  useEffect(() => {
    engineRef.current?.syncCartItems(cart);
  }, [cart]);

  // Sync audio mute
  useEffect(() => {
    engineRef.current?.audio.setMuted(muted);
  }, [muted]);

  const handleAddFunds = useCallback((amount: number) => {
    const cleanAmt = Math.round(amount * 100) / 100;
    if (cleanAmt <= 0) return;
    engineRef.current?.audio.playUiClick();
    const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setWallet((prev) => {
      const nextBal = Math.round((prev.balance + cleanAmt) * 100) / 100;
      const tx: WalletTransaction = {
        id: `tx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'deposit',
        label: 'Added funds to wallet',
        amount: cleanAmt,
        timestamp: nowStr,
        balanceAfter: nextBal,
      };
      return {
        balance: nextBal,
        transactions: [tx, ...prev.transactions].slice(0, 15),
      };
    });
  }, []);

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
    setActiveReceipt(null);
    setWalletOpen(false);
    if (engineRef.current) {
      engineRef.current.startCheckoutSequence();
    } else {
      setPhase('checkout');
    }
  }, [cart.length]);

  const handleConfirmPayment = useCallback(() => {
    if (cart.length === 0) return;
    const lineItems = cart
      .map((item) => {
        const def = PRODUCT_MAP[item.productId];
        if (!def) return null;
        return {
          productId: def.id,
          name: def.name,
          brand: def.brand,
          quantity: item.quantity,
          unitPrice: def.price,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const subtotal = lineItems.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
    const tax = Math.round(subtotal * 0.05 * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;
    const totalCount = lineItems.reduce((sum, l) => sum + l.quantity, 0);

    if (wallet.balance + 0.001 < total) return;

    const walletBefore = wallet.balance;
    const walletAfter = Math.max(0, Math.round((walletBefore - total) * 100) / 100);
    const receiptId = `FM-${String(Math.floor(100000 + Math.random() * 900000))}`;
    const paidAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const receipt: ReceiptRecord = {
      receiptId,
      paidAt,
      items: lineItems,
      totalCount,
      subtotal,
      tax,
      total,
      walletBefore,
      walletAfter,
    };

    const tx: WalletTransaction = {
      id: `tx-${Date.now()}`,
      type: 'payment',
      label: `FreshMart Bill #${receiptId}`,
      amount: total,
      timestamp: paidAt,
      balanceAfter: walletAfter,
      itemCount: totalCount,
    };

    setWallet((prev) => ({
      balance: walletAfter,
      transactions: [tx, ...prev.transactions].slice(0, 15),
    }));
    setActiveReceipt(receipt);
    setCart([]);
    engineRef.current?.audio.playCheckoutChime();
  }, [cart, wallet.balance]);

  const handleNewTrip = useCallback(() => {
    setActiveReceipt(null);
    setWalletOpen(false);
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
                  onClick={() => setWalletOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-black/10 text-xs font-semibold text-[#182026] shadow-md hover:bg-white cursor-pointer whitespace-nowrap shrink-0"
                  style={{ background: 'rgba(250, 249, 246, 0.94)' }}
                  title="Open personal wallet"
                >
                  <Wallet className="w-3.5 h-3.5 text-[#1A4D3E]" />
                  <span className="font-mono-nums font-bold text-[#1A4D3E]">
                    ${wallet.balance.toFixed(2)}
                  </span>
                </button>
                <button
                  onClick={() => engineRef.current?.toggleCameraMode()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-black/10 text-xs font-semibold text-[#182026] shadow-md hover:bg-white cursor-pointer whitespace-nowrap shrink-0"
                  style={{ background: 'rgba(250, 249, 246, 0.94)' }}
                  title="Switch camera view (V)"
                >
                  {cameraMode === 'first_person' ? (
                    <Eye className="w-3.5 h-3.5 text-[#1A4D3E]" />
                  ) : (
                    <User className="w-3.5 h-3.5 text-[#1A4D3E]" />
                  )}
                  <span>{cameraMode === 'first_person' ? '1P View' : '3P View'}</span>
                </button>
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
                walletBalance={wallet.balance}
                onOpenWallet={() => setWalletOpen(true)}
                onIncrease={addProductToCart}
                onDecrease={decreaseProduct}
                onRemove={removeProduct}
                onClear={clearCart}
                onCheckout={handleCheckout}
              />
            </div>
          </div>

          {/* Bottom Row: Minimap (left) + Quiet Controls Hint (right) */}
          <div className="flex items-end justify-between gap-4">
            <Minimap
              mapState={mapState}
              navTarget={navTarget}
              onSelectAisle={handleLocateAisle}
            />

            {/* One-Click Scan & Pay CTA when anywhere near the checkout lanes with items */}
            {mapState.nearCheckout && cart.length > 0 && !scanStatus.active && (
              <button
                onClick={handleCheckout}
                className="pointer-events-auto mb-2 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-[#1A4D3E] hover:bg-[#133A2E] text-white border border-emerald-300/35 shadow-xl cursor-pointer font-display text-xs font-bold whitespace-nowrap"
              >
                <ScanBarcode className="w-4 h-4 text-emerald-200" />
                <span>Scan &amp; Pay (${totalBill.toFixed(2)})</span>
                <span className="px-1.5 py-0.5 rounded bg-white/15 font-mono-nums text-[10px]">
                  E
                </span>
              </button>
            )}

            {/* Checkout Conveyor Scanning Banner (only shown during animated lane checkout) */}
            {scanStatus.active && (
              <div className="pointer-events-auto mb-2 flex items-center gap-3 px-4 py-2.5 rounded-lg bg-[#15241F] text-white border border-emerald-400/35 shadow-xl">
                <div className="text-left">
                  <p className="text-xs font-bold leading-tight">
                    Scanning at Lane {scanStatus.laneId ?? 1} ({scanStatus.scannedCount}/{scanStatus.totalCount})
                  </p>
                  <p className="text-[11px] text-emerald-200 truncate max-w-[200px]">
                    {scanStatus.currentName}
                  </p>
                </div>
                <button
                  onClick={() => engineRef.current?.skipCheckoutSequence()}
                  className="px-2.5 py-1 rounded bg-white/12 hover:bg-white/22 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Receipt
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
              <span>Shift Sprint</span>
              <span aria-hidden="true">·</span>
              <span>V View</span>
              <span aria-hidden="true">·</span>
              <span>Drag Look</span>
              <span aria-hidden="true">·</span>
              <span>E Pick Up</span>
            </div>
          </div>
        </div>
      )}

      {/* World-Anchored Floating Item Bubble (floats directly over hovered/selected shelf item) */}
      {phase === 'playing' && !scanStatus.active && !walletOpen && (
        <ItemBubble
          ref={bubbleRef}
          prompt={prompt}
          onAction={() => engineRef.current?.triggerInteract()}
        />
      )}

      {/* Personal Wallet Modal */}
      {walletOpen && (
        <WalletModal
          balance={wallet.balance}
          transactions={wallet.transactions}
          onAddFunds={handleAddFunds}
          onClose={() => setWalletOpen(false)}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <PauseModal
          onResume={() => setPhase('playing')}
          onTeleportEntrance={handleTeleportEntrance}
          onRestart={handleNewTrip}
        />
      )}

      {/* Billing & Payment Done Receipt Modal */}
      {phase === 'checkout' && (
        <CheckoutModal
          items={cart}
          walletBalance={wallet.balance}
          receipt={activeReceipt}
          onAddFunds={handleAddFunds}
          onConfirmPayment={handleConfirmPayment}
          onContinueShopping={() => {
            setActiveReceipt(null);
            setPhase('playing');
          }}
          onNewTrip={handleNewTrip}
        />
      )}
    </div>
  );
}
