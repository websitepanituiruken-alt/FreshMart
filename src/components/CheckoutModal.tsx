import { useMemo } from 'react';
import { CheckCircle2, RotateCcw, ShoppingBag } from 'lucide-react';
import { PRODUCT_MAP } from '../data/catalog';
import { getProductThumbnail } from '../game/textures';
import type { CartItem } from '../types/store';

interface CheckoutModalProps {
  items: CartItem[];
  onContinueShopping: () => void;
  onNewTrip: () => void;
}

export function CheckoutModal({
  items,
  onContinueShopping,
  onNewTrip,
}: CheckoutModalProps) {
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

  const receiptTime = useMemo(() => {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#101816]/72 pointer-events-auto">
      <div className="w-full max-w-lg rounded-xl bg-[#FAF9F6] border border-black/10 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-6 py-5 bg-[#1A4D3E] text-white flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold mb-1">
              <CheckCircle2 className="w-4 h-4" />
              <span>Order Complete</span>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              FreshMart Receipt
            </h2>
            <p className="text-xs text-white/75 mt-0.5 font-mono-nums">
              {totalCount} items · Today at {receiptTime}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-white/70">Final Total</p>
            <p className="font-mono-nums text-2xl font-bold text-white">
              ${total.toFixed(2)}
            </p>
          </div>
        </div>

        {/* Receipt items */}
        <div className="flex-1 overflow-y-auto store-scroll divide-y divide-black/8 px-6 py-2">
          {items.map((item) => {
            const def = PRODUCT_MAP[item.productId];
            if (!def) return null;
            return (
              <div
                key={item.productId}
                className="flex items-center gap-3 py-3"
              >
                <img
                  src={getProductThumbnail(def)}
                  alt={def.name}
                  className="w-11 h-11 rounded border border-black/8 object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#182026] truncate">
                    {def.name}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {def.brand} · {item.quantity} × ${def.price.toFixed(2)}
                  </p>
                </div>
                <span className="font-mono-nums text-sm font-bold text-[#182026]">
                  ${(def.price * item.quantity).toFixed(2)}
                </span>
              </div>
            );
          })}
        </div>

        {/* Totals */}
        <div className="px-6 py-4 bg-[#F2F0EA] border-t border-black/8 space-y-1.5 text-sm">
          <div className="flex justify-between text-[#5B6670]">
            <span>Subtotal</span>
            <span className="font-mono-nums">${subtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-[#5B6670]">
            <span>Sales Tax (5%)</span>
            <span className="font-mono-nums">${tax.toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-bold text-base text-[#182026] pt-2 border-t border-black/10">
            <span>Amount Paid</span>
            <span className="font-mono-nums text-[#1A4D3E]">
              ${total.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="px-6 py-4 bg-[#FAF9F6] border-t border-black/8 flex items-center justify-end gap-3">
          <button
            onClick={onContinueShopping}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-black/12 text-xs font-semibold text-[#182026] hover:bg-black/5 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Keep Browsing
          </button>
          <button
            onClick={onNewTrip}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1A4D3E] hover:bg-[#133A2E] text-white text-xs font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Start New Trip
          </button>
        </div>
      </div>
    </div>
  );
}
