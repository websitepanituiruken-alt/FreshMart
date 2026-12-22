import { Play, RotateCcw, MapPin } from 'lucide-react';

interface PauseModalProps {
  onResume: () => void;
  onTeleportEntrance: () => void;
  onRestart: () => void;
}

export function PauseModal({
  onResume,
  onTeleportEntrance,
  onRestart,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#101816]/68 pointer-events-auto">
      <div className="w-full max-w-sm rounded-xl bg-[#FAF9F6] border border-black/10 shadow-2xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#182026] tracking-tight">
            Shopping Paused
          </h2>
          <p className="text-xs text-[#64748B] mt-1">
            Take a breather or review the store controls below.
          </p>
        </div>

        <div className="space-y-2 py-3 border-y border-black/8 text-xs">
          <div className="flex justify-between">
            <span className="text-[#5B6670]">Walk / Push Cart</span>
            <span className="font-mono-nums font-semibold text-[#182026]">W A S D / Arrows</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#5B6670]">Pick Up / Checkout</span>
            <span className="font-mono-nums font-semibold text-[#182026]">E / Space / Click</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#5B6670]">Rotate Camera / Zoom</span>
            <span className="font-mono-nums font-semibold text-[#182026]">Drag / Scroll</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#5B6670]">Pause / Resume</span>
            <span className="font-mono-nums font-semibold text-[#182026]">Esc / P</span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#1A4D3E] hover:bg-[#133A2E] text-white font-display font-bold text-sm cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Resume Shopping
          </button>
          <button
            onClick={() => {
              onTeleportEntrance();
              onResume();
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-black/12 text-[#182026] font-semibold text-xs hover:bg-black/5 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-[#1A4D3E]" />
            Teleport to Entrance
          </button>
          <button
            onClick={onRestart}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-black/12 text-[#991B1B] font-semibold text-xs hover:bg-red-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Cart &amp; Restart
          </button>
        </div>
      </div>
    </div>
  );
}
