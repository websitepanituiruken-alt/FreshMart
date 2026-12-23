import { useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Wallet,
  X,
} from 'lucide-react';
import type { WalletTransaction } from '../types/store';

interface WalletModalProps {
  balance: number;
  transactions: WalletTransaction[];
  onAddFunds: (amount: number) => void;
  onClose: () => void;
}

const PRESET_AMOUNTS = [25, 50, 100, 250];

export function WalletModal({
  balance,
  transactions,
  onAddFunds,
  onClose,
}: WalletModalProps) {
  const [customAmount, setCustomAmount] = useState('');
  const [error, setError] = useState('');

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(customAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Enter a valid amount greater than $0.');
      return;
    }
    if (parsed > 5000) {
      setError('Maximum single top-up is $5,000.');
      return;
    }
    setError('');
    onAddFunds(Math.round(parsed * 100) / 100);
    setCustomAmount('');
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#101816]/70 pointer-events-auto">
      <div className="w-full max-w-md rounded-xl bg-[#FAF9F6] border border-black/10 shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        {/* Header Balance Card */}
        <div className="px-6 py-5 bg-[#1A4D3E] text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-white/12 flex items-center justify-center">
                <Wallet className="w-4.5 h-4.5 text-emerald-200" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-emerald-200 uppercase tracking-wider">
                  Personal Wallet
                </p>
                <p className="font-mono-nums text-3xl font-bold leading-tight mt-0.5">
                  ${balance.toFixed(2)}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close wallet"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-white/70 mt-3">
            Used automatically when you pay at checkout. Balance is saved on this device.
          </p>
        </div>

        {/* Add Money Controls */}
        <div className="px-6 py-4 border-b border-black/8 space-y-3">
          <p className="text-xs font-bold text-[#182026]">Add Money</p>
          <div className="grid grid-cols-4 gap-2">
            {PRESET_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => {
                  setError('');
                  onAddFunds(amt);
                }}
                className="py-2 rounded-lg border border-[#1A4D3E]/25 bg-white hover:bg-[#1A4D3E] hover:text-white text-[#1A4D3E] font-mono-nums text-xs font-bold transition-colors cursor-pointer"
              >
                +${amt}
              </button>
            ))}
          </div>

          <form onSubmit={handleCustomSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono-nums font-bold text-[#64748B]">
                $
              </span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max="5000"
                value={customAmount}
                onChange={(e) => {
                  setCustomAmount(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Custom amount"
                className="w-full pl-6 pr-3 py-2 rounded-lg border border-black/15 bg-white text-xs font-mono-nums text-[#182026] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1A4D3E]"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A4D3E] hover:bg-[#133A2E] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>
          {error && <p className="text-[11px] font-medium text-[#B91C1C]">{error}</p>}
        </div>

        {/* Recent Transactions */}
        <div className="flex-1 overflow-y-auto store-scroll px-6 py-4 space-y-2.5">
          <p className="text-xs font-bold text-[#182026]">Recent Activity</p>
          {transactions.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4 text-center">
              No transactions yet. Top up or pay at checkout to see history.
            </p>
          ) : (
            <div className="divide-y divide-black/6">
              {transactions.map((tx) => {
                const isDeposit = tx.type === 'deposit';
                return (
                  <div
                    key={tx.id}
                    className="flex items-center gap-3 py-2.5"
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                        isDeposit
                          ? 'bg-emerald-100 text-[#1A4D3E]'
                          : 'bg-[#F2ECE6] text-[#9A3412]'
                      }`}
                    >
                      {isDeposit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#182026] truncate">
                        {tx.label}
                      </p>
                      <p className="text-[11px] text-[#64748B] font-mono-nums">
                        {tx.timestamp}
                        {tx.itemCount ? ` · ${tx.itemCount} items` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono-nums text-xs font-bold ${
                          isDeposit ? 'text-[#1A4D3E]' : 'text-[#182026]'
                        }`}
                      >
                        {isDeposit ? '+' : '-'}${tx.amount.toFixed(2)}
                      </p>
                      <p className="font-mono-nums text-[10px] text-[#64748B]">
                        Bal ${tx.balanceAfter.toFixed(2)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
