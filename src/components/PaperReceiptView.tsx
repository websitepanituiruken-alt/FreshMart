import { useMemo, useState } from 'react';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import type { ReceiptRecord } from '../types/store';

interface PaperReceiptViewProps {
  receipt: ReceiptRecord;
  onBack: () => void;
}

function formatReceiptText(receipt: ReceiptRecord): string {
  const line = '----------------------------------------';
  const dline = '========================================';
  const rows = [
    dline,
    '               FRESHMART                ',
    '        Virtual Supermarket #042        ',
    '       480 Market Street, Downtown      ',
    '            Tel: (555) 014-8290         ',
    dline,
    `RECEIPT NO : #${receipt.receiptId}`,
    `TIME       : ${receipt.paidAt}`,
    `CASHIER    : SELF-CHECKOUT`,
    `PAYMENT    : PERSONAL WALLET`,
    line,
    'QTY  ITEM                         AMOUNT',
    line,
  ];

  for (const item of receipt.items) {
    const qty = String(item.quantity).padEnd(4, ' ');
    const name = item.name.slice(0, 24).padEnd(25, ' ');
    const amt = `$${(item.unitPrice * item.quantity).toFixed(2)}`.padStart(9, ' ');
    rows.push(`${qty} ${name}${amt}`);
    rows.push(`     @${item.unitPrice.toFixed(2)} each`);
  }

  rows.push(line);
  rows.push(`ITEMS COUNT : ${receipt.totalCount}`);
  rows.push(`SUBTOTAL    :`.padEnd(31, ' ') + `$${receipt.subtotal.toFixed(2)}`.padStart(9, ' '));
  rows.push(`TAX (5%)    :`.padEnd(31, ' ') + `$${receipt.tax.toFixed(2)}`.padStart(9, ' '));
  rows.push(dline);
  rows.push(`TOTAL PAID  :`.padEnd(31, ' ') + `$${receipt.total.toFixed(2)}`.padStart(9, ' '));
  rows.push(line);
  rows.push(`WALLET BEF  :`.padEnd(31, ' ') + `$${receipt.walletBefore.toFixed(2)}`.padStart(9, ' '));
  rows.push(`DEDUCTED    :`.padEnd(31, ' ') + `-$${receipt.total.toFixed(2)}`.padStart(9, ' '));
  rows.push(`WALLET BAL  :`.padEnd(31, ' ') + `$${receipt.walletAfter.toFixed(2)}`.padStart(9, ' '));
  rows.push(dline);
  rows.push('     THANK YOU FOR SHOPPING WITH US     ');
  rows.push('          Please come again!            ');
  rows.push(dline);
  return rows.join('\n');
}

export function PaperReceiptView({ receipt, onBack }: PaperReceiptViewProps) {
  const [downloaded, setDownloaded] = useState(false);

  const dateLabel = useMemo(() => {
    return new Date().toLocaleDateString([], {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }, []);

  // Deterministic barcode bars generated from receiptId so each bill looks authentic
  const barcodeBars = useMemo(() => {
    const seedStr = receipt.receiptId;
    const bars: number[] = [];
    for (let i = 0; i < 48; i++) {
      const ch = seedStr.charCodeAt(i % seedStr.length);
      bars.push(((ch * (i + 7) * 13) % 3) + 1);
    }
    return bars;
  }, [receipt.receiptId]);

  const handleDownload = () => {
    const text = formatReceiptText(receipt);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FreshMart-Receipt-${receipt.receiptId}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2200);
  };

  const handleNativePrint = () => {
    try {
      window.print();
    } catch {
      // Some sandboxed iframes block native print dialogs; slip view & download remain available.
    }
  };

  return (
    <div className="print-receipt-overlay fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-[#101816]/82 pointer-events-auto">
      {/* Top Action Bar (hidden when printing on paper) */}
      <div className="no-print mb-3 w-full max-w-[360px] flex items-center justify-between gap-2">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
        <div className="flex items-center gap-2">
          <button
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {downloaded ? 'Saved' : 'Download'}
          </button>
          <button
            onClick={handleNativePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A4D3E] hover:bg-[#133A2E] text-white text-xs font-bold border border-emerald-300/35 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Slip
          </button>
        </div>
      </div>

      {/* Traditional Thermal Paper Supermarket Bill */}
      <div className="print-receipt-slip w-full max-w-[360px] max-h-[80vh] overflow-y-auto store-scroll drop-shadow-2xl">
        <div className="receipt-edge-top" aria-hidden="true" />
        <div className="bg-[#FFFEF8] text-[#1C1E21] px-6 py-5 font-mono-nums text-[12px] leading-relaxed">
          {/* Store Header */}
          <div className="text-center pb-3 border-b border-dashed border-[#8E9499]">
            <p className="text-lg font-bold tracking-[0.22em] text-[#111315]">
              FRESHMART
            </p>
            <p className="text-[11px] tracking-wider uppercase text-[#4B5158]">
              Virtual Supermarket · Store #042
            </p>
            <p className="text-[10px] text-[#606770] mt-0.5">
              480 Market Street, Downtown
            </p>
            <p className="text-[10px] text-[#606770]">
              Tel: (555) 014-8290 · GSTIN 29FMART0421Z
            </p>
          </div>

          {/* Receipt Metadata */}
          <div className="py-2.5 border-b border-dashed border-[#8E9499] text-[11px] space-y-0.5">
            <div className="flex justify-between">
              <span className="text-[#5C636B]">RECEIPT NO</span>
              <span className="font-bold">#{receipt.receiptId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5C636B]">DATE / TIME</span>
              <span>
                {dateLabel} · {receipt.paidAt}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5C636B]">TERMINAL</span>
              <span>SELF-CHECKOUT</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5C636B]">PAYMENT</span>
              <span className="font-bold">PERSONAL WALLET</span>
            </div>
          </div>

          {/* Column Headers */}
          <div className="flex justify-between text-[10px] font-bold tracking-wider uppercase text-[#4B5158] py-2 border-b border-dashed border-[#8E9499]">
            <span>QTY  ITEM</span>
            <span>AMOUNT</span>
          </div>

          {/* Itemized Bill Lines */}
          <div className="py-2 border-b border-dashed border-[#8E9499] space-y-2">
            {receipt.items.map((item) => (
              <div key={item.productId} className="text-[11px]">
                <div className="flex items-start justify-between gap-3">
                  <span className="font-medium text-[#111315]">
                    {String(item.quantity).padStart(2, ' ')} × {item.name}
                  </span>
                  <span className="font-bold shrink-0">
                    ${(item.unitPrice * item.quantity).toFixed(2)}
                  </span>
                </div>
                <p className="text-[10px] text-[#6B7280] pl-7">
                  {item.brand} · ${item.unitPrice.toFixed(2)} each
                </p>
              </div>
            ))}
          </div>

          {/* Totals Section */}
          <div className="py-2.5 border-b border-dashed border-[#8E9499] space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="text-[#5C636B]">TOTAL ITEMS</span>
              <span>{receipt.totalCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5C636B]">SUBTOTAL</span>
              <span>${receipt.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5C636B]">SALES TAX (5%)</span>
              <span>${receipt.tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold pt-1.5 mt-1 border-t border-double border-[#1C1E21]">
              <span>TOTAL PAID</span>
              <span>${receipt.total.toFixed(2)}</span>
            </div>
          </div>

          {/* Wallet Deduction Proof */}
          <div className="py-2.5 border-b border-dashed border-[#8E9499] space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="text-[#5C636B]">WALLET BEFORE</span>
              <span>${receipt.walletBefore.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span className="text-[#5C636B]">WALLET DEDUCTED</span>
              <span>-${receipt.total.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>WALLET BALANCE</span>
              <span>${receipt.walletAfter.toFixed(2)}</span>
            </div>
          </div>

          {/* Authentic Barcode Strip */}
          <div className="pt-4 pb-2 flex flex-col items-center">
            <div className="flex items-stretch h-10 gap-[1.5px]" aria-hidden="true">
              {barcodeBars.map((w, idx) => (
                <span
                  key={idx}
                  className={idx % 2 === 0 ? 'bg-[#111315]' : 'bg-transparent'}
                  style={{ width: `${w}px` }}
                />
              ))}
            </div>
            <p className="text-[10px] tracking-[0.28em] text-[#374151] mt-1">
              {receipt.receiptId}
            </p>
          </div>

          {/* Footer Note */}
          <div className="text-center pt-2 text-[10px] text-[#5C636B] space-y-0.5">
            <p className="font-bold tracking-wider uppercase text-[#111315]">
              *** PAYMENT DONE ***
            </p>
            <p>Thank you for shopping at FreshMart!</p>
            <p>Keep this slip for exchanges within 7 days.</p>
          </div>
        </div>
        <div className="receipt-edge-bottom" aria-hidden="true" />
      </div>
    </div>
  );
}
