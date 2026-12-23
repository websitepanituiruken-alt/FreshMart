import { useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  ScanBarcode,
  ShoppingCart,
  Trash2,
  Wallet,
} from 'lucide-react';
import { PRODUCT_MAP } from '../data/catalog';
import { getProductThumbnail } from '../game/textures';
import type { CartItem } from '../types/store';

interface ShoppingCartPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  items: CartItem[];
  walletBalance: number;
  onOpenWallet: () => void;
  onIncrease: (productId: string) => void;
  onDecrease: (productId: string) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
  onCheckout: () => void;
}

export function ShoppingCartPanel({
  open,
  onToggleOpen,
  items,
  walletBalance,
  onOpenWallet,
  onIncrease,
  onDecrease,
  onRemove,
  onClear,
  onCheckout,
}: ShoppingCartPanelProps) {
  const { totalCount, subtotal } = useMemo(() => {
    let count = 0;
    let sum = 0;
    for (const item of items) {
      const def = PRODUCT_MAP[item.productId];
      if (!def) continue;
      count += item.quantity;
      sum += def.price * item.quantity;
    }
    return { totalCount: count, subtotal: sum };
  }, [items]);

  const tax = subtotal * 0.05;
  const total = subtotal + tax;

  if (!open) {
    return (
      <button
        onClick={onToggleOpen}
        className="pointer-events-auto inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border border-black/10 text-xs font-semibold text-[#182026] shadow-md cursor-pointer hover:bg-white whitespace-nowrap shrink-0"
        style={{ background: 'rgba(250, 249, 246, 0.94)' }}
        aria-label="Open shopping cart"
      >
        <ChevronLeft className="w-3.5 h-3.5 text-[#64748B]" />
        <ShoppingCart className="w-3.5 h-3.5 text-[#1A4D3E]" />
        <span>Cart ({totalCount})</span>
        <span className="font-mono-nums text-[#1A4D3E] font-bold">
          ${subtotal.toFixed(2)}
        </span>
      </button>
    );
  }

  return (
    <aside
      className="pointer-events-auto w-[308px] max-h-[calc(100vh-92px)] flex flex-col rounded-lg border border-black/10 shadow-lg overflow-hidden"
      style={{ background: 'rgba(250, 249, 246, 0.96)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-black/8">
        <div className="flex items-center gap-2">
          <ShoppingCart className="w-4 h-4 text-[#1A4D3E]" />
          <h2 className="font-display text-sm font-bold text-[#182026] tracking-tight">
            Shopping Cart
          </h2>
          <span className="text-xs text-[#64748B] font-mono-nums">
            · {totalCount}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {items.length > 0 && (
            <button
              onClick={onClear}
              className="px-2 py-1 rounded text-[11px] font-medium text-[#991B1B] hover:bg-red-50 cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          )}
          <button
            onClick={onToggleOpen}
            className="p-1 rounded hover:bg-black/6 text-[#5B6670] cursor-pointer"
            aria-label="Collapse shopping cart"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Item List */}
      <div className="flex-1 overflow-y-auto store-scroll divide-y divide-black/6">
        {items.length === 0 ? (
          <div className="px-5 py-10 text-center space-y-2">
            <div className="w-10 h-10 mx-auto rounded-full bg-black/5 flex items-center justify-center">
              <ShoppingCart className="w-5 h-5 text-[#64748B]" />
            </div>
            <p className="text-xs font-medium text-[#182026]">Your cart is empty</p>
            <p className="text-[11px] text-[#64748B] leading-relaxed">
              Walk up to any shelf and press{' '}
              <span className="font-mono-nums font-semibold text-[#182026]">E</span>{' '}
              or <span className="font-mono-nums font-semibold text-[#182026]">Space</span>{' '}
              to collect items.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const def = PRODUCT_MAP[item.productId];
            if (!def) return null;
            const thumb = getProductThumbnail(def);
            const atMax = item.quantity >= def.initialStock;

            return (
              <div
                key={item.productId}
                className="flex items-start gap-2.5 px-3.5 py-2.5 hover:bg-black/[0.02]"
              >
                <img
                  src={thumb}
                  alt={def.name}
                  className="w-12 h-12 rounded-md border border-black/8 object-cover shrink-0 bg-[#F4F3EF]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[#182026] leading-snug truncate">
                      {def.name}
                    </p>
                    <button
                      onClick={() => onRemove(item.productId)}
                      className="text-[#8A949E] hover:text-[#B91C1C] cursor-pointer shrink-0 p-0.5"
                      aria-label={`Remove ${def.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-[#64748B] truncate">
                    {def.unit} · ${def.price.toFixed(2)} each
                  </p>
                  <div className="flex items-center justify-between mt-1.5">
                    <div className="inline-flex items-center rounded border border-black/12 bg-white">
                      <button
                        onClick={() => onDecrease(item.productId)}
                        className="w-6 h-6 flex items-center justify-center text-[#182026] hover:bg-black/5 cursor-pointer"
                        aria-label={`Decrease quantity of ${def.name}`}
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-mono-nums font-semibold text-[#182026]">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => onIncrease(item.productId)}
                        disabled={atMax}
                        className={`w-6 h-6 flex items-center justify-center text-[#182026] ${
                          atMax
                            ? 'opacity-30 cursor-not-allowed'
                            : 'hover:bg-black/5 cursor-pointer'
                        }`}
                        aria-label={`Increase quantity of ${def.name}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-xs font-mono-nums font-bold text-[#182026]">
                      ${(def.price * item.quantity).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bill Summary & Checkout CTA */}
      <div className="px-4 py-3 border-t border-black/8 bg-[#F4F2EC] space-y-2">
        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-[#5B6670]">
            <span>Subtotal</span>
            <span className="font-mono-nums">${subtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-[#5B6670]">
            <span>Tax (5%)</span>
            <span className="font-mono-nums">${tax.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm font-bold text-[#182026] pt-1 border-t border-black/8">
            <span>Total</span>
            <span className="font-mono-nums text-[#1A4D3E]">
              ${total.toFixed(2)}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenWallet}
            className="w-full flex items-center justify-between pt-1 text-[11px] hover:opacity-80 cursor-pointer"
          >
            <span className="inline-flex items-center gap-1 text-[#5B6670] font-medium">
              <Wallet className="w-3 h-3 text-[#1A4D3E]" />
              Wallet Balance
            </span>
            <span
              className={`font-mono-nums font-bold ${
                total > walletBalance ? 'text-[#C2410C]' : 'text-[#1A4D3E]'
              }`}
            >
              ${walletBalance.toFixed(2)}
              {total > walletBalance ? ' · Top up' : ''}
            </span>
          </button>
        </div>
        <button
          onClick={onCheckout}
          disabled={items.length === 0}
          className={`w-full py-2.5 rounded-lg font-display text-xs font-bold transition-colors inline-flex items-center justify-center gap-2 ${
            items.length === 0
              ? 'bg-black/10 text-[#64748B] cursor-not-allowed'
              : 'bg-[#1A4D3E] hover:bg-[#133A2E] text-white cursor-pointer'
          }`}
        >
          <ScanBarcode className="w-4 h-4" />
          <span>Scan &amp; Checkout</span>
        </button>
      </div>
    </aside>
  );
}
