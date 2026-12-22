import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';

interface WelcomeScreenProps {
  onStart: () => void;
}

export function WelcomeScreen({ onStart }: WelcomeScreenProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-start pointer-events-auto">
      {/* Subtle architectural dark gradient scrim on left side leaving 3D store bright and visible */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(16,28,24,0.88) 0%, rgba(16,28,24,0.68) 40%, rgba(16,28,24,0.12) 100%)',
        }}
      />

      <div className="relative z-10 w-full max-w-xl px-8 sm:px-14 py-10 flex flex-col gap-7 text-white">
        {/* Bespoke inline SVG Brand Wordmark */}
        <div className="flex items-center gap-3.5">
          <svg
            width="44"
            height="44"
            viewBox="0 0 44 44"
            fill="none"
            aria-hidden="true"
          >
            <rect width="44" height="44" rx="10" fill="#1A4D3E" />
            <path
              d="M11 14H14.5L17.6 26.8H30.8L33 18.5H16"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="19" cy="31.5" r="2.2" fill="#34D399" />
            <circle cx="29" cy="31.5" r="2.2" fill="#34D399" />
            <path
              d="M22.5 14C22.5 10.8 25.2 9 27.5 9C27.5 11.8 25.4 14 22.5 14Z"
              fill="#6EE7B7"
            />
          </svg>
          <div>
            <span className="font-display text-xl font-bold tracking-tight text-white">
              FreshMart
            </span>
            <p className="text-xs text-white/70 tracking-wide">
              Interactive 3D Virtual Supermarket
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <h1
            className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-white"
            style={{ textWrap: 'balance' }}
          >
            Walk every aisle and fill your cart in real time.
          </h1>
          <p className="text-[15px] leading-relaxed text-white/80 max-w-md">
            Explore 10 stocked grocery departments, steer your shopping cart with
            smooth third-person controls, pick items straight off the shelves, and
            complete checkout at the front registers.
          </p>
        </div>

        {/* Crisp flat instruction summary */}
        <div className="grid grid-cols-2 gap-x-8 gap-y-2.5 text-sm text-white/82 border-t border-white/15 pt-5 max-w-md">
          <div>
            <span className="font-mono-nums text-xs text-emerald-300 font-semibold">
              W / A / S / D
            </span>
            <p className="text-xs text-white/70 mt-0.5">Walk &amp; push cart</p>
          </div>
          <div>
            <span className="font-mono-nums text-xs text-emerald-300 font-semibold">
              E or Space
            </span>
            <p className="text-xs text-white/70 mt-0.5">Pick up or checkout</p>
          </div>
          <div>
            <span className="font-mono-nums text-xs text-emerald-300 font-semibold">
              Mouse Drag
            </span>
            <p className="text-xs text-white/70 mt-0.5">Look around &amp; zoom</p>
          </div>
          <div>
            <span className="font-mono-nums text-xs text-emerald-300 font-semibold">
              Search &amp; Map
            </span>
            <p className="text-xs text-white/70 mt-0.5">Highlight aisle route</p>
          </div>
        </div>

        <div className="flex flex-col gap-3 pt-1">
          <button
            onClick={onStart}
            className="w-fit inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#22A06B] hover:bg-[#1B8A5B] text-white font-display font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Start Shopping
            <ArrowRight className="w-4 h-4" />
          </button>
          <p className="text-xs text-white/55">
            WASD Move · Mouse Orbit · E / Space Pick Up · Esc Pause
          </p>
        </div>
      </div>
    </div>
  );
}
