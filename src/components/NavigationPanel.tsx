import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  MapPin,
  RotateCcw,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { AISLES, PRODUCTS } from '../data/catalog';
import type { NavTarget } from '../types/store';

interface NavigationPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  navTarget: NavTarget | null;
  onLocateAisle: (aisleId: number) => void;
  onLocateProduct: (productId: string) => void;
  onLocateCheckout: () => void;
  onClearTarget: () => void;
  onTeleportEntrance: () => void;
  onQuickAdd: (productId: string) => void;
}

export function NavigationPanel({
  open,
  onToggleOpen,
  navTarget,
  onLocateAisle,
  onLocateProduct,
  onLocateCheckout,
  onClearTarget,
  onTeleportEntrance,
  onQuickAdd,
}: NavigationPanelProps) {
  const [query, setQuery] = useState('');

  const trimmed = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!trimmed) return [];
    return PRODUCTS.filter(
      (p) =>
        p.name.toLowerCase().includes(trimmed) ||
        p.brand.toLowerCase().includes(trimmed) ||
        AISLES.find((a) => a.id === p.aisleId)?.name.toLowerCase().includes(trimmed),
    ).slice(0, 12);
  }, [trimmed]);

  if (!open) {
    return (
      <button
        onClick={onToggleOpen}
        className="pointer-events-auto inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-black/10 text-xs font-semibold text-[#182026] shadow-md cursor-pointer transition-colors hover:bg-white whitespace-nowrap shrink-0"
        style={{ background: 'rgba(250, 249, 246, 0.94)' }}
        aria-label="Open aisle navigation"
      >
        <Compass className="w-3.5 h-3.5 text-[#1A4D3E]" />
        <span>Aisles &amp; Search</span>
        <ChevronRight className="w-3.5 h-3.5 text-[#64748B]" />
      </button>
    );
  }

  return (
    <aside
      className="pointer-events-auto w-[276px] max-h-[calc(100vh-235px)] flex flex-col rounded-lg border border-black/10 shadow-lg overflow-hidden"
      style={{ background: 'rgba(250, 249, 246, 0.96)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-black/8">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-[#1A4D3E]" />
          <h2 className="font-display text-xs font-bold text-[#182026] tracking-tight">
            Store Directory
          </h2>
        </div>
        <button
          onClick={onToggleOpen}
          className="p-1 rounded hover:bg-black/6 text-[#5B6670] cursor-pointer"
          aria-label="Collapse directory"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Product Search */}
      <div className="px-3 pt-2.5 pb-2 border-b border-black/6">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products or aisles..."
            className="w-full pl-8 pr-7 py-1.5 rounded-md bg-white border border-black/12 text-xs text-[#182026] placeholder:text-[#8A949E] focus:outline-none focus:border-[#1A4D3E]"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-2 text-[#64748B] hover:text-[#182026] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Active Guidance Indicator */}
        {navTarget && (
          <div className="mt-2 flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-[#E6F4EE] text-[#124234] text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate font-medium">{navTarget.label}</span>
            </div>
            <button
              onClick={onClearTarget}
              className="text-[#124234]/70 hover:text-[#124234] cursor-pointer shrink-0"
              aria-label="Clear guide"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Results or Aisles */}
      <div className="flex-1 overflow-y-auto store-scroll px-2 py-2">
        {trimmed ? (
          matches.length === 0 ? (
            <p className="text-xs text-[#64748B] px-2 py-4 text-center">
              No matching products found.
            </p>
          ) : (
            <div className="space-y-1">
              {matches.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-black/4"
                >
                  <button
                    onClick={() => onLocateProduct(p.id)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <p className="text-xs font-medium text-[#182026] truncate">
                      {p.name}
                    </p>
                    <p className="text-[11px] text-[#64748B] font-mono-nums">
                      Aisle {p.aisleId} · ${p.price.toFixed(2)}
                    </p>
                  </button>
                  <button
                    onClick={() => onQuickAdd(p.id)}
                    className="px-2 py-1 rounded bg-[#1A4D3E] text-white text-[10px] font-semibold hover:bg-[#143D31] cursor-pointer whitespace-nowrap shrink-0"
                    title="Add straight to cart"
                  >
                    + Add
                  </button>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-0.5">
            {AISLES.map((aisle) => {
              const isSelected = navTarget?.aisleId === aisle.id;
              return (
                <button
                  key={aisle.id}
                  onClick={() => onLocateAisle(aisle.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1A4D3E] text-white'
                      : 'text-[#182026] hover:bg-black/5'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded text-[11px] font-mono-nums font-bold flex items-center justify-center shrink-0 text-white"
                    style={{ background: isSelected ? '#22A06B' : aisle.accentColor }}
                  >
                    {aisle.id}
                  </span>
                  <span className="text-xs font-medium truncate flex-1">
                    {aisle.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Quick Navigation Actions */}
      <div className="px-2.5 py-2 border-t border-black/8 grid grid-cols-2 gap-1.5 bg-[#F4F2EC]">
        <button
          onClick={onLocateCheckout}
          className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-white border border-black/10 text-[11px] font-semibold text-[#182026] hover:bg-[#E6F4EE] hover:border-[#1A4D3E]/30 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ShoppingBag className="w-3 h-3 text-[#1A4D3E]" />
          Checkout
        </button>
        <button
          onClick={onTeleportEntrance}
          className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-white border border-black/10 text-[11px] font-semibold text-[#182026] hover:bg-black/5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3 h-3 text-[#5B6670]" />
          Entrance
        </button>
      </div>
    </aside>
  );
}
