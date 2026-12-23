import { forwardRef } from 'react';
import { ShoppingBag } from 'lucide-react';
import type { ShelfInteractPrompt } from '../types/store';

interface ItemBubbleProps {
  prompt: ShelfInteractPrompt | null;
  onAction: () => void;
}

/**
 * Floating speech-style bubble anchored directly above the hovered or selected 3D item.
 * Position is updated imperatively via ref (`transform: translate3d(...)`) at 60fps
 * without triggering React re-renders.
 */
export const ItemBubble = forwardRef<HTMLDivElement, ItemBubbleProps>(
  ({ prompt, onAction }, ref) => {
    const isCheckout = prompt?.type === 'checkout';
    const canReach = prompt?.canReach !== false;

    return (
      <div
        ref={ref}
        className="fixed left-0 top-0 z-30 pointer-events-none will-change-transform"
        style={{
          transform: 'translate3d(-9999px, -9999px, 0)',
          opacity: prompt ? 1 : 0,
        }}
      >
        {prompt && (
          <div className="relative -translate-x-1/2 -translate-y-full pb-2.5 flex flex-col items-center">
            <button
              type="button"
              onClick={onAction}
              disabled={!canReach && !isCheckout}
              className={`pointer-events-auto text-left rounded-xl px-3.5 py-2.5 border shadow-xl transition-colors min-w-[186px] max-w-[238px] ${
                isCheckout
                  ? 'bg-[#1A4D3E] border-emerald-300/40 text-white cursor-pointer hover:bg-[#143D31]'
                  : canReach
                    ? 'bg-[#FAF9F6] border-[#1A4D3E]/25 text-[#182026] cursor-pointer hover:bg-white'
                    : 'bg-[#FAF9F6]/95 border-black/15 text-[#182026] cursor-default'
              }`}
            >
              {isCheckout ? (
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/25 flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-3.5 h-3.5 text-emerald-200" />
                  </div>
                  <div>
                    <p className="font-display text-xs font-bold leading-tight">
                      Checkout Counter
                    </p>
                    <p className="text-[11px] text-emerald-200 font-medium mt-0.5">
                      Press E or click to pay
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-display text-xs font-bold leading-snug text-[#182026]">
                      {prompt.name}
                    </p>
                    {prompt.price !== undefined && (
                      <span className="font-mono-nums text-xs font-bold text-[#1A4D3E] shrink-0">
                        ${prompt.price.toFixed(2)}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-[#5B6670] font-mono-nums">
                    {prompt.remainingStock ?? 0} on shelf
                    {(prompt.inCartQty ?? 0) > 0
                      ? ` · ${prompt.inCartQty} in cart`
                      : prompt.unit
                        ? ` · ${prompt.unit}`
                        : ''}
                  </p>

                  <div className="pt-1 border-t border-black/8 flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`font-semibold ${
                        canReach ? 'text-[#1A4D3E]' : 'text-[#9A6324]'
                      }`}
                    >
                      {canReach ? prompt.actionText : 'Walk closer to pick'}
                    </span>
                    {canReach && (
                      <span className="px-1.5 py-0.5 rounded bg-[#1A4D3E] text-white font-mono-nums text-[10px] font-bold leading-none">
                        E
                      </span>
                    )}
                  </div>
                </div>
              )}
            </button>

            {/* Downward speech-bubble pointer tail */}
            <div
              className="w-3 h-3 rotate-45 -mt-1.5 border-r border-b"
              style={{
                background: isCheckout ? '#1A4D3E' : '#FAF9F6',
                borderColor: isCheckout
                  ? 'rgba(110, 231, 183, 0.4)'
                  : 'rgba(26, 77, 62, 0.25)',
              }}
            />
          </div>
        )}
      </div>
    );
  },
);

ItemBubble.displayName = 'ItemBubble';
