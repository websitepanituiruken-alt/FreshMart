import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Printer,
  RotateCcw,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import { PRODUCT_MAP } from '../data/catalog';
import { getProductThumbnail } from '../game/textures';
import type { CartItem, ReceiptRecord } from '../types/store';
import { PaperReceiptView } from './PaperReceiptView';

interface CheckoutModalProps {
  items: CartItem[];
  walletBalance: number;
  receipt: ReceiptRecord | null;
  onAddFunds: (amount: number) => void;
  onConfirmPayment: () => void;
  onContinueShopping: () => void;
  onNewTrip: () => void;
}

export function CheckoutModal({
  items,
  walletBalance,
  receipt,
  onAddFunds,
  onConfirmPayment,
  onContinueShopping,
  onNewTrip,
}: CheckoutModalProps) {
  const [showPaperReceipt, setShowPaperReceipt] = useState(false);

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

  const tax = Math.round(subtotal * 0.05 * 100) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;
  const shortfall = Math.max(0, Math.round((total - walletBalance) * 100) / 100);
  const canAfford = walletBalance + 0.001 >= total;
  const remainingAfterPay = Math.max(0, walletBalance - total);

  // Stage 2: Official Payment Done Receipt after wallet deduction
  if (receipt) {
    if (showPaperReceipt) {
      return (
        <PaperReceiptView
          receipt={receipt}
          onBack={() => setShowPaperReceipt(false)}
        />
      );
    }

    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#101816]/75 pointer-events-auto">
        <div className="w-full max-w-lg rounded-xl bg-[#FAF9F6] border border-black/10 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
          {/* Paid Header */}
          <div className="px-6 py-5 bg-[#1A4D3E] text-white flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold mb-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Payment Done</span>
              </div>
              <h2 className="font-display text-2xl font-bold tracking-tight">
                FreshMart Receipt
              </h2>
              <p className="text-xs text-white/75 mt-0.5 font-mono-nums">
                #{receipt.receiptId} · {receipt.totalCount} items · {receipt.paidAt}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] text-emerald-200 font-medium">Paid via Wallet</p>
              <p className="font-mono-nums text-2xl font-bold text-white">
                ${receipt.total.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Receipt Line Items */}
          <div className="flex-1 overflow-y-auto store-scroll divide-y divide-black/8 px-6 py-2">
            {receipt.items.map((item) => {
              const def = PRODUCT_MAP[item.productId];
              return (
                <div key={item.productId} className="flex items-center gap-3 py-3">
                  {def && (
                    <img
                      src={getProductThumbnail(def)}
                      alt={item.name}
                      className="w-10 h-10 rounded border border-black/8 object-cover shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#182026] truncate">
                      {item.name}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {item.brand} · {item.quantity} × ${item.unitPrice.toFixed(2)}
                    </p>
                  </div>
                  <span className="font-mono-nums text-sm font-bold text-[#182026]">
                    ${(item.unitPrice * item.quantity).toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Bill + Wallet Deduction Breakdown */}
          <div className="px-6 py-4 bg-[#F2F0EA] border-t border-black/8 space-y-2 text-xs">
            <div className="flex justify-between text-[#5B6670]">
              <span>Subtotal</span>
              <span className="font-mono-nums">${receipt.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-[#5B6670]">
              <span>Sales Tax (5%)</span>
              <span className="font-mono-nums">${receipt.tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-[#182026] pt-1.5 border-t border-black/10">
              <span>Total Paid</span>
              <span className="font-mono-nums text-[#1A4D3E]">
                ${receipt.total.toFixed(2)}
              </span>
            </div>

            <div className="mt-2 pt-2.5 border-t border-dashed border-black/15 space-y-1">
              <div className="flex items-center justify-between text-[#5B6670]">
                <span className="inline-flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-[#1A4D3E]" />
                  Wallet Before
                </span>
                <span className="font-mono-nums">${receipt.walletBefore.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#9A3412] font-semibold">
                <span>Deducted</span>
                <span className="font-mono-nums">-${receipt.total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#182026] font-bold">
                <span>Wallet Balance Remaining</span>
                <span className="font-mono-nums text-[#1A4D3E]">
                  ${receipt.walletAfter.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="px-6 py-4 bg-[#FAF9F6] border-t border-black/8 flex flex-wrap items-center justify-between gap-2.5">
            <button
              onClick={() => setShowPaperReceipt(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-black/12 text-xs font-semibold text-[#182026] hover:bg-black/5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <div className="flex items-center gap-2.5">
              <button
                onClick={onContinueShopping}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-black/12 text-xs font-semibold text-[#182026] hover:bg-black/5 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Keep Shopping
              </button>
              <button
                onClick={onNewTrip}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1A4D3E] hover:bg-[#133A2E] text-white text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                New Trip
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Stage 1: Confirm Bill & Pay from Personal Wallet
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#101816]/75 pointer-events-auto">
      <div className="w-full max-w-lg rounded-xl bg-[#FAF9F6] border border-black/10 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-5 bg-[#1A4D3E] text-white flex items-start justify-between gap-4">
          <div>
            <p className="text-emerald-200 text-xs font-semibold mb-1">
              Ready to Pay
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Billing Summary
            </h2>
            <p className="text-xs text-white/75 mt-0.5 font-mono-nums">
              {totalCount} scanned {totalCount === 1 ? 'item' : 'items'}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[11px] text-white/70">Amount Due</p>
            <p className="font-mono-nums text-2xl font-bold text-white">
              ${total.toFixed(2)}
            </p>
          </div>
        </div>

        {/* Scanned Items */}
        <div className="flex-1 overflow-y-auto store-scroll divide-y divide-black/8 px-6 py-2">
          {items.map((item) => {
            const def = PRODUCT_MAP[item.productId];
            if (!def) return null;
            return (
              <div key={item.productId} className="flex items-center gap-3 py-3">
                <img
                  src={getProductThumbnail(def)}
                  alt={def.name}
                  className="w-10 h-10 rounded border border-black/8 object-cover shrink-0"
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

        {/* Totals & Personal Wallet Payment Card */}
        <div className="px-6 py-4 bg-[#F2F0EA] border-t border-black/8 space-y-3">
          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-[#5B6670]">
              <span>Subtotal</span>
              <span className="font-mono-nums">${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-[#5B6670]">
              <span>Sales Tax (5%)</span>
              <span className="font-mono-nums">${tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-[#182026] pt-1.5 border-t border-black/10">
              <span>Total Bill</span>
              <span className="font-mono-nums">${total.toFixed(2)}</span>
            </div>
          </div>

          <div
            className={`rounded-lg border p-3 space-y-2 ${
              canAfford
                ? 'bg-white border-[#1A4D3E]/25'
                : 'bg-[#FFF7ED] border-[#EA580C]/35'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#182026]">
                <Wallet className="w-4 h-4 text-[#1A4D3E]" />
                Personal Wallet
              </span>
              <span className="font-mono-nums font-bold text-[#182026]">
                ${walletBalance.toFixed(2)}
              </span>
            </div>

            {canAfford ? (
              <div className="flex items-center justify-between text-[11px] text-[#5B6670] font-mono-nums">
                <span>Balance after payment</span>
                <span className="font-bold text-[#1A4D3E]">
                  ${remainingAfterPay.toFixed(2)}
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C2410C]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Need ${shortfall.toFixed(2)} more to pay this bill
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onAddFunds(Math.ceil(shortfall * 100) / 100)}
                    className="px-2.5 py-1 rounded bg-[#1A4D3E] hover:bg-[#133A2E] text-white font-mono-nums text-[11px] font-bold cursor-pointer"
                  >
                    +${shortfall.toFixed(2)} exact
                  </button>
                  {[25, 50, 100].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => onAddFunds(amt)}
                      className="px-2.5 py-1 rounded border border-[#1A4D3E]/30 bg-white hover:bg-emerald-50 text-[#1A4D3E] font-mono-nums text-[11px] font-bold cursor-pointer"
                    >
                      +${amt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="px-6 py-4 bg-[#FAF9F6] border-t border-black/8 flex items-center justify-between gap-3">
          <button
            onClick={onContinueShopping}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-black/12 text-xs font-semibold text-[#182026] hover:bg-black/5 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Keep Browsing
          </button>
          <button
            onClick={onConfirmPayment}
            disabled={!canAfford || items.length === 0}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold transition-colors ${
              canAfford && items.length > 0
                ? 'bg-[#1A4D3E] hover:bg-[#133A2E] text-white cursor-pointer'
                : 'bg-black/10 text-[#64748B] cursor-not-allowed'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            Pay ${total.toFixed(2)} from Wallet
          </button>
        </div>
      </div>
    </div>
  );
}
