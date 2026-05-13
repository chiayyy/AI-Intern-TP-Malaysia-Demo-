'use client';

import { useState, useRef, useCallback, useEffect, DragEvent, ChangeEvent } from 'react';

/* ─── Types ──────────────────────────────────────────────────── */
type Tab = 'extract' | 'analytics';
type Category =
  | 'Grocery' | 'Food & Dining' | 'Entertainment' | 'Transportation'
  | 'Health & Beauty' | 'Household' | 'Electronics' | 'Clothing' | 'Others';

interface LineItem {
  name: string; code: string; quantity: string;
  unit: string; unit_price: string; total_price: string;
}
interface ReceiptData {
  merchant_name: string; date: string; total_amount: string;
  currency: string; category: Category; items: LineItem[];
}
interface Submission extends ReceiptData { id: number; submittedAt: string; }

/* ─── Constants ──────────────────────────────────────────────── */
const STORAGE_KEY = 'receipt_submissions';
const BUDGET_KEY  = 'receipt_budget';

const CATS: Category[] = [
  'Grocery','Food & Dining','Entertainment','Transportation',
  'Health & Beauty','Household','Electronics','Clothing','Others',
];

const C: Record<Category, { t: string; bg: string; b: string }> = {
  'Grocery':         { t:'#15803D', bg:'#DCFCE7', b:'#22C55E' },
  'Food & Dining':   { t:'#C2410C', bg:'#FFF7ED', b:'#F97316' },
  'Entertainment':   { t:'#6D28D9', bg:'#F3E8FF', b:'#8B5CF6' },
  'Transportation':  { t:'#0369A1', bg:'#E0F2FE', b:'#0EA5E9' },
  'Health & Beauty': { t:'#BE185D', bg:'#FCE7F3', b:'#EC4899' },
  'Household':       { t:'#92400E', bg:'#FEF9C3', b:'#EAB308' },
  'Electronics':     { t:'#1D4ED8', bg:'#EFF6FF', b:'#3B82F6' },
  'Clothing':        { t:'#7E22CE', bg:'#F5F3FF', b:'#A855F7' },
  'Others':          { t:'#374151', bg:'#F3F4F6', b:'#9CA3AF' },
};

const EMPTY_ITEM: LineItem = { name:'', code:'', quantity:'', unit:'', unit_price:'', total_price:'' };
const EMPTY: ReceiptData = {
  merchant_name:'', date:'', total_amount:'', currency:'MYR', category:'Others', items:[],
};

/* ─── Helpers ────────────────────────────────────────────────── */
function compressImage(file: File, maxPx = 1200): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d')!.drawImage(img, 0, 0, w, h);
      resolve(cv.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject; img.src = url;
  });
}

function loadSubs(): Submission[] {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'); } catch { return []; }
}
function saveSubs(s: Submission[]) { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); }

function subMonth(s: Submission): string {
  if (s.date?.match(/^\d{4}-\d{2}/)) return s.date.slice(0, 7);
  return s.submittedAt.slice(0, 7);
}

function monthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  return new Date(parseInt(y), parseInt(m) - 1).toLocaleString('default', { month: 'long', year: 'numeric' });
}

function calcStats(history: Submission[]) {
  const now = new Date();
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const tm = fmt(now);
  const lm = fmt(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const thisItems = history.filter(s => subMonth(s) === tm);
  const lastItems = history.filter(s => subMonth(s) === lm);
  const sum = (a: Submission[]) => a.reduce((s, x) => s + (parseFloat(x.total_amount) || 0), 0);
  const thisTotal = sum(thisItems);
  const lastTotal = sum(lastItems);
  const catTotals: Partial<Record<Category, number>> = {};
  for (const s of thisItems) {
    const cat = (s.category || 'Others') as Category;
    catTotals[cat] = (catTotals[cat] || 0) + (parseFloat(s.total_amount) || 0);
  }
  return { thisTotal, lastTotal, tm, lm, catTotals, count: thisItems.length };
}

/* ─── Category Badge ─────────────────────────────────────────── */
function CatBadge({ cat }: { cat: Category }) {
  const cfg = C[cat] ?? C.Others;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full"
      style={{ color: cfg.t, background: cfg.bg }}>
      <span className="w-1.5 h-1.5 rounded-full inline-block shrink-0" style={{ background: cfg.b }} />
      {cat}
    </span>
  );
}

/* ─── Field ──────────────────────────────────────────────────── */
function Field({ label, id, type = 'text', value, onChange, placeholder }: {
  label: string; id: string; type?: string;
  value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-[#374151] mb-1.5">{label}</label>
      <input id={id} type={type} value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-11 border border-[#E4E7EB] rounded-xl px-4 text-[#0F172A] text-sm
          focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent
          hover:border-[#94A3B8] transition-all duration-150 placeholder:text-[#CBD5E1] bg-white" />
    </div>
  );
}

/* ─── Category Select ────────────────────────────────────────── */
function CatSelect({ value, onChange }: { value: Category; onChange: (c: Category) => void }) {
  return (
    <div>
      <label className="block text-sm font-medium text-[#374151] mb-1.5">Category</label>
      <select value={value} onChange={e => onChange(e.target.value as Category)}
        className="w-full h-11 border border-[#E4E7EB] rounded-xl px-4 text-[#0F172A] text-sm
          focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent
          hover:border-[#94A3B8] transition-all duration-150 bg-white cursor-pointer appearance-none">
        {CATS.map(c => <option key={c} value={c}>{c}</option>)}
      </select>
    </div>
  );
}

/* ─── Items Table ────────────────────────────────────────────── */
function ItemsTable({ items, currency, totalAmount, onChange }: {
  items: LineItem[]; currency: string; totalAmount: string;
  onChange: (items: LineItem[]) => void;
}) {
  const update = (i: number, key: keyof LineItem, val: string) => {
    const next = [...items]; next[i] = { ...next[i], [key]: val }; onChange(next);
  };
  const remove = (i: number) => onChange(items.filter((_, idx) => idx !== i));
  const add    = ()          => onChange([...items, { ...EMPTY_ITEM }]);

  const computedSum = items.reduce((s, it) => s + (parseFloat(it.total_price) || 0), 0);
  const grandTotal  = parseFloat(totalAmount) || 0;
  const isMatch     = grandTotal > 0 && Math.abs(computedSum - grandTotal) < 0.02;

  const cellCls = `w-full h-8 bg-transparent text-xs text-[#0F172A] px-2
    border-0 focus:outline-none focus:ring-1 focus:ring-[#2563EB] focus:rounded
    placeholder:text-[#CBD5E1]`;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-[#374151]">Line Items</span>
          {items.length > 0 && (
            <span className="text-xs bg-[#EFF6FF] text-[#2563EB] font-medium px-2 py-0.5 rounded-full border border-[#BFDBFE]">
              {items.length}
            </span>
          )}
        </div>
        <button type="button" onClick={add}
          className="flex items-center gap-1 text-xs text-[#2563EB] font-medium
            hover:bg-[#EFF6FF] px-2.5 py-1.5 rounded-lg transition-all duration-150 cursor-pointer">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Add item
        </button>
      </div>

      {items.length === 0 ? (
        <div className="border-2 border-dashed border-[#E4E7EB] rounded-xl py-6 text-center">
          <p className="text-[#94A3B8] text-sm">No items extracted</p>
          <button type="button" onClick={add}
            className="mt-2 text-xs text-[#2563EB] font-medium hover:underline cursor-pointer">
            Add manually
          </button>
        </div>
      ) : (
        <div className="border border-[#E4E7EB] rounded-xl overflow-hidden">
          <div className="grid items-center bg-[#F8FAFC] border-b border-[#E4E7EB] px-3 py-2"
            style={{ gridTemplateColumns: '1fr 52px 56px 80px 80px 28px' }}>
            {['Item Name / Code', 'Qty', 'Unit', 'Unit Price', 'Total', ''].map((h, idx) => (
              <span key={idx} className={`text-xs font-medium text-[#94A3B8] ${idx >= 3 ? 'text-right' : ''}`}>{h}</span>
            ))}
          </div>

          {items.map((item, i) => (
            <div key={i} className="grid px-3 py-1.5 border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC] transition-colors"
              style={{ gridTemplateColumns: '1fr 52px 56px 80px 80px 28px', alignItems: 'start' }}>
              <div className="flex flex-col gap-0.5 py-1">
                <input value={item.name} onChange={e => update(i, 'name', e.target.value)}
                  placeholder="Item name"
                  className="w-full bg-transparent text-xs text-[#0F172A] border-0 focus:outline-none focus:ring-1 focus:ring-[#2563EB] focus:rounded placeholder:text-[#CBD5E1]" />
                <input value={item.code} onChange={e => update(i, 'code', e.target.value)}
                  placeholder="Item code"
                  className="w-full bg-transparent text-[10px] text-[#94A3B8] font-mono border-0 focus:outline-none focus:ring-1 focus:ring-[#2563EB] focus:rounded placeholder:text-[#E2E8F0]" />
              </div>
              <input value={item.quantity} onChange={e => update(i, 'quantity', e.target.value)}
                placeholder="1" className={`${cellCls} text-center mt-1`} />
              <input value={item.unit} onChange={e => update(i, 'unit', e.target.value)}
                placeholder="pcs" className={`${cellCls} text-center mt-1`} />
              <input value={item.unit_price} onChange={e => update(i, 'unit_price', e.target.value)}
                placeholder="0.00" className={`${cellCls} text-right mt-1`} />
              {(() => {
                const qty = parseFloat(item.quantity), up = parseFloat(item.unit_price), tp = parseFloat(item.total_price);
                const bad = qty > 0 && up > 0 && Math.abs(qty * up - tp) > 0.02;
                return (
                  <input value={item.total_price} onChange={e => update(i, 'total_price', e.target.value)}
                    placeholder="0.00"
                    className={`${cellCls} text-right mt-1 ${bad ? 'text-[#D97706] font-semibold' : ''}`}
                    title={bad ? `Expected ${(qty * up).toFixed(2)}` : undefined} />
                );
              })()}
              <button type="button" onClick={() => remove(i)}
                className="flex items-center justify-center w-6 h-6 rounded-md text-[#CBD5E1]
                  hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-all duration-150 cursor-pointer mx-auto mt-1"
                aria-label="Remove item">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}

          {items.length > 0 && (
            <div className="grid items-center bg-[#F8FAFC] border-t border-[#E4E7EB] px-3 py-2.5"
              style={{ gridTemplateColumns: '1fr 52px 56px 80px 80px 28px' }}>
              <div className="col-span-4 flex items-center gap-2">
                <span className="text-xs font-medium text-[#64748B]">
                  {items.length} item{items.length !== 1 ? 's' : ''}
                </span>
                {grandTotal > 0 && (isMatch ? (
                  <span className="flex items-center gap-1 text-xs text-[#059669] font-medium bg-[#D1FAE5] px-2 py-0.5 rounded-full">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                    Totals match
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-[#D97706] font-medium bg-[#FEF3C7] px-2 py-0.5 rounded-full">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                    </svg>
                    Off by {currency} {Math.abs(computedSum - grandTotal).toFixed(2)}
                  </span>
                ))}
              </div>
              <span className={`text-xs font-semibold text-right ${isMatch ? 'text-[#059669]' : 'text-[#D97706]'}`}>
                {currency} {computedSum.toFixed(2)}
              </span>
              <span />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── Liquid Circle ──────────────────────────────────────────── */
function LiquidCircle({ pct, amount, budget, currency }: {
  pct: number; amount: number; budget: number; currency: string;
}) {
  const cl = Math.min(110, Math.max(0, pct));
  const waveY = Math.max(-12, 174 - (cl / 100) * 162);
  const A = 8;

  const wavePath = (yOff: number) => {
    const y = waveY + yOff;
    return [
      `M 0 ${y}`,
      `C 12.5 ${y - A}  37.5 ${y - A}  50 ${y}`,
      `C 62.5 ${y + A}  87.5 ${y + A} 100 ${y}`,
      `C 112.5 ${y - A} 137.5 ${y - A} 150 ${y}`,
      `C 162.5 ${y + A} 187.5 ${y + A} 200 ${y}`,
      `C 212.5 ${y - A} 237.5 ${y - A} 250 ${y}`,
      `C 262.5 ${y + A} 287.5 ${y + A} 300 ${y}`,
      `C 312.5 ${y - A} 337.5 ${y - A} 350 ${y}`,
      `C 362.5 ${y + A} 387.5 ${y + A} 400 ${y}`,
      `L 400 200 L 0 200 Z`,
    ].join(' ');
  };

  const over   = cl >= 100;
  const warn   = cl >= 75;
  const main   = over ? '#DC2626' : warn ? '#D97706' : '#2563EB';
  const bgFill = over ? '#FEF2F2' : warn ? '#FFFBEB' : '#EFF6FF';

  return (
    <div className="flex flex-col items-center gap-2">
      <svg viewBox="0 0 200 200" className="w-44 h-44 drop-shadow-sm" aria-label={`${cl.toFixed(0)}% of budget used`}>
        <defs>
          <clipPath id="lc">
            <circle cx="100" cy="100" r="86" />
          </clipPath>
        </defs>
        <circle cx="100" cy="100" r="93" fill="none" stroke={main} strokeWidth="2.5" opacity="0.18" />
        <circle cx="100" cy="100" r="86" fill={bgFill} />

        {cl > 0 && (
          <g clipPath="url(#lc)">
            <path d={wavePath(0)} fill={main} opacity="0.22">
              <animateTransform attributeName="transform" type="translate"
                from="0 0" to="-200 0" dur="5s" repeatCount="indefinite" />
            </path>
            <path d={wavePath(-5)} fill={main} opacity="0.5">
              <animateTransform attributeName="transform" type="translate"
                from="-70 0" to="-270 0" dur="3.5s" repeatCount="indefinite" />
            </path>
            <rect x="0" y={waveY + A + 1} width="200" height={200 - waveY - A} fill={main} opacity="0.62" />
          </g>
        )}

        <text x="100" y="92" textAnchor="middle"
          fill={warn ? main : '#0F172A'} fontSize="30" fontWeight="700" fontFamily="system-ui,sans-serif">
          {cl.toFixed(0)}%
        </text>
        <text x="100" y="110" textAnchor="middle" fill="#475569" fontSize="10.5" fontFamily="system-ui,sans-serif">
          {currency} {amount.toFixed(2)} spent
        </text>
        {budget > 0 && (
          <text x="100" y="126" textAnchor="middle" fill="#94A3B8" fontSize="9.5" fontFamily="system-ui,sans-serif">
            of {currency} {budget.toFixed(2)} budget
          </text>
        )}
      </svg>

      {over && (
        <span className="text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] px-3 py-1 rounded-full border border-[#FECACA]">
          Over budget!
        </span>
      )}
      {!over && warn && (
        <span className="text-xs font-semibold text-[#D97706] bg-[#FFFBEB] px-3 py-1 rounded-full border border-[#FDE68A]">
          Approaching limit
        </span>
      )}
    </div>
  );
}

/* ─── Month Comparison ───────────────────────────────────────── */
function MonthComparison({ thisTotal, lastTotal, tm, lm, currency }: {
  thisTotal: number; lastTotal: number; tm: string; lm: string; currency: string;
}) {
  if (thisTotal === 0 && lastTotal === 0) return (
    <div className="flex flex-col justify-center h-full text-center py-6">
      <p className="text-[#94A3B8] text-sm">No spending data yet</p>
      <p className="text-[#CBD5E1] text-xs mt-1">Submit receipts to see trends</p>
    </div>
  );

  const thisIndex  = lastTotal > 0 ? (thisTotal / lastTotal) * 100 : (thisTotal > 0 ? 150 : 0);
  const diff       = thisIndex - 100;
  const isMore     = diff > 0;
  const maxVal     = Math.max(thisTotal, lastTotal, 0.01);

  return (
    <div className="space-y-5 py-2">
      <p className="text-sm font-semibold text-[#0F172A]">vs Last Month</p>

      {/* Last month */}
      <div>
        <div className="flex justify-between items-baseline mb-1.5">
          <span className="text-xs text-[#64748B]">{monthLabel(lm)}</span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-[#94A3B8] tabular-nums">100</span>
            <span className="text-xs font-semibold text-[#374151] tabular-nums">
              {currency} {lastTotal.toFixed(2)}
            </span>
          </div>
        </div>
        <div className="h-3 bg-[#F1F5F9] rounded-full overflow-hidden">
          <div className="h-full bg-[#CBD5E1] rounded-full transition-all duration-700"
            style={{ width: lastTotal > 0 ? '100%' : '4px' }} />
        </div>
      </div>

      {/* This month */}
      <div>
        <div className="flex justify-between items-baseline mb-1.5">
          <span className="text-xs font-medium text-[#0F172A]">{monthLabel(tm)}</span>
          <div className="flex items-center gap-2">
            <span className={`text-xs font-mono font-bold tabular-nums ${isMore ? 'text-[#DC2626]' : 'text-[#059669]'}`}>
              {thisIndex.toFixed(0)}
            </span>
            <span className="text-xs font-semibold text-[#374151] tabular-nums">
              {currency} {thisTotal.toFixed(2)}
            </span>
          </div>
        </div>
        <div className="h-3 bg-[#F1F5F9] rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-700 ${isMore ? 'bg-[#EF4444]' : 'bg-[#10B981]'}`}
            style={{ width: `${Math.min(100, (thisTotal / maxVal) * 100)}%` }} />
        </div>
      </div>

      {/* Delta badge */}
      <div className={`text-xs font-semibold text-center px-4 py-2.5 rounded-xl
        ${isMore ? 'bg-[#FEF2F2] text-[#DC2626]' : 'bg-[#D1FAE5] text-[#059669]'}`}>
        {lastTotal === 0
          ? 'No previous month data to compare'
          : `${isMore ? '▲' : '▼'} ${Math.abs(diff).toFixed(1)} index points ${isMore ? 'more' : 'less'} than last month`}
      </div>
    </div>
  );
}

/* ─── Category Breakdown ─────────────────────────────────────── */
function CategoryBreakdown({ catTotals, total, currency }: {
  catTotals: Partial<Record<Category, number>>; total: number; currency: string;
}) {
  const entries = (Object.entries(catTotals) as [Category, number][])
    .sort(([, a], [, b]) => b - a);

  if (!entries.length) return (
    <div className="py-8 text-center">
      <p className="text-[#94A3B8] text-sm">No spending data this month</p>
    </div>
  );

  return (
    <div className="space-y-3.5">
      {entries.map(([cat, amt]) => {
        const cfg = C[cat] ?? C.Others;
        const pct = total > 0 ? (amt / total) * 100 : 0;
        return (
          <div key={cat}>
            <div className="flex justify-between items-center mb-1.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: cfg.b }} />
                <span className="text-xs font-medium text-[#374151]">{cat}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs text-[#94A3B8] tabular-nums">{pct.toFixed(1)}%</span>
                <span className="text-xs font-semibold text-[#0F172A] tabular-nums w-24 text-right">
                  {currency} {amt.toFixed(2)}
                </span>
              </div>
            </div>
            <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
              <div className="h-full rounded-full transition-all duration-700"
                style={{ width: `${pct}%`, background: cfg.b }} />
            </div>
          </div>
        );
      })}
      <div className="flex justify-between pt-1 border-t border-[#F1F5F9]">
        <span className="text-xs font-semibold text-[#374151]">Total this month</span>
        <span className="text-xs font-bold text-[#0F172A] tabular-nums">
          {currency} {total.toFixed(2)}
        </span>
      </div>
    </div>
  );
}

/* ─── Edit Modal ─────────────────────────────────────────────── */
function EditModal({ sub, onSave, onClose }: {
  sub: Submission; onSave: (s: Submission) => void; onClose: () => void;
}) {
  const [form, setForm] = useState<Submission>({ ...sub });

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto shadow-2xl animate-fade-in">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-[#E4E7EB] px-6 py-4 flex items-center gap-3 z-10">
          <div className="w-7 h-7 bg-[#EFF6FF] rounded-lg flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-[#2563EB]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125" />
            </svg>
          </div>
          <h3 className="font-semibold text-[#0F172A] text-sm">Edit Submission</h3>
          <button onClick={onClose}
            className="ml-auto w-8 h-8 flex items-center justify-center rounded-lg text-[#94A3B8]
              hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer transition-all" aria-label="Close">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form className="p-6 space-y-5" onSubmit={e => { e.preventDefault(); onSave(form); }}>
          <Field label="Merchant Name" id="em" value={form.merchant_name}
            onChange={v => setForm(f => ({ ...f, merchant_name: v }))} placeholder="e.g. AEON" />
          <Field label="Date" id="ed" type="date" value={form.date}
            onChange={v => setForm(f => ({ ...f, date: v }))} />
          <div className="grid grid-cols-2 gap-4">
            <Field label="Total Amount" id="et" value={form.total_amount}
              onChange={v => setForm(f => ({ ...f, total_amount: v }))} placeholder="0.00" />
            <Field label="Currency" id="ec" value={form.currency}
              onChange={v => setForm(f => ({ ...f, currency: v }))} placeholder="MYR" />
          </div>
          <CatSelect value={form.category} onChange={v => setForm(f => ({ ...f, category: v }))} />
          <div className="border-t border-[#F1F5F9]" />
          <ItemsTable items={form.items} currency={form.currency} totalAmount={form.total_amount}
            onChange={items => setForm(f => ({ ...f, items }))} />
          <div className="flex gap-3 pt-2 sticky bottom-0 bg-white pb-2">
            <button type="button" onClick={onClose}
              className="flex-1 h-11 border border-[#E4E7EB] rounded-xl text-[#64748B] text-sm font-medium
                hover:bg-[#F1F5F9] cursor-pointer transition-all">
              Cancel
            </button>
            <button type="submit"
              className="flex-[2] h-11 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-sm font-semibold
                cursor-pointer transition-all shadow-sm">
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ─── History List ───────────────────────────────────────────── */
function HistoryList({ history, onEdit, onDelete }: {
  history: Submission[];
  onEdit: (s: Submission) => void;
  onDelete: (id: number) => void;
}) {
  const [expandedId, setExpId] = useState<number | null>(null);

  if (!history.length) return (
    <div className="py-10 text-center">
      <p className="text-[#94A3B8] text-sm">No submissions yet</p>
      <p className="text-[#CBD5E1] text-xs mt-1">Extract and submit receipts to see them here</p>
    </div>
  );

  return (
    <div className="divide-y divide-[#F1F5F9]">
      {history.map(sub => {
        const expanded = expandedId === sub.id;
        return (
          <div key={sub.id} className="px-6 py-4">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-[#0F172A] text-sm truncate">
                    {sub.merchant_name || 'Unknown merchant'}
                  </span>
                  {sub.date && <span className="text-xs text-[#94A3B8]">{sub.date}</span>}
                </div>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <CatBadge cat={sub.category || 'Others'} />
                  <span className="text-xs font-semibold text-[#059669]">
                    {[sub.currency, parseFloat(sub.total_amount || '0').toFixed(2)].filter(Boolean).join(' ')}
                  </span>
                  <span className="text-xs text-[#CBD5E1]">{sub.items.length} items</span>
                </div>
                <div className="mt-1">
                  <span className="text-[10px] text-[#CBD5E1]">
                    {new Date(sub.submittedAt).toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0 ml-1">
                <button onClick={() => setExpId(expanded ? null : sub.id)}
                  className="text-xs text-[#2563EB] font-medium px-2.5 py-1.5 rounded-lg
                    hover:bg-[#EFF6FF] transition-all cursor-pointer">
                  {expanded ? 'Hide' : 'Details'}
                </button>
                <button onClick={() => onEdit(sub)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-[#94A3B8]
                    hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-all cursor-pointer" aria-label="Edit">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round"
                      d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                  </svg>
                </button>
                <button onClick={() => onDelete(sub.id)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-[#CBD5E1]
                    hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-all cursor-pointer" aria-label="Delete">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round"
                      d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                  </svg>
                </button>
              </div>
            </div>

            {expanded && sub.items.length > 0 && (
              <div className="mt-3 border border-[#E4E7EB] rounded-xl overflow-hidden animate-fade-in">
                <div className="grid bg-[#F8FAFC] border-b border-[#E4E7EB] px-3 py-2"
                  style={{ gridTemplateColumns: '1fr 50px 54px 76px 76px' }}>
                  {['Item', 'Qty', 'Unit', 'Unit Price', 'Total'].map((h, i) => (
                    <span key={i} className={`text-xs font-medium text-[#94A3B8] ${i >= 3 ? 'text-right' : ''}`}>{h}</span>
                  ))}
                </div>
                {sub.items.map((it, i) => (
                  <div key={i} className="grid px-3 py-2 border-b border-[#F1F5F9] last:border-0 text-xs"
                    style={{ gridTemplateColumns: '1fr 50px 54px 76px 76px' }}>
                    <div>
                      <div className="text-[#0F172A] font-medium">{it.name}</div>
                      {it.code && <div className="text-[#94A3B8] font-mono text-[10px]">{it.code}</div>}
                    </div>
                    <span className="text-[#64748B] text-center self-center">{it.quantity}</span>
                    <span className="text-[#64748B] text-center self-center">{it.unit}</span>
                    <span className="text-[#64748B] text-right self-center tabular-nums">{it.unit_price}</span>
                    <span className="text-[#0F172A] font-semibold text-right self-center tabular-nums">{it.total_price}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ─── Main Page ──────────────────────────────────────────────── */
export default function Home() {
  const [tab, setTab]         = useState<Tab>('extract');
  const [preview, setPreview] = useState<string | null>(null);
  const [imageData, setImgData] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [loadingStep, setStep]  = useState('');
  const [form, setForm]         = useState<ReceiptData>(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [submitted, setSubmit]  = useState(false);
  const [error, setError]       = useState<string | null>(null);

  const [history, setHistory]     = useState<Submission[]>([]);
  const [budget, setBudget]       = useState('');
  const [budgetInput, setBudgetIn] = useState('');
  const [editSub, setEditSub]     = useState<Submission | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setHistory(loadSubs());
    const b = localStorage.getItem(BUDGET_KEY) || '';
    setBudget(b); setBudgetIn(b);
  }, []);

  const saveBudget = () => {
    const val = budgetInput.trim();
    localStorage.setItem(BUDGET_KEY, val);
    setBudget(val);
  };

  const processFile = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file (JPG, PNG, WEBP, etc.)'); return;
    }
    setError(null); setShowForm(false); setSubmit(false);
    const compressed = await compressImage(file);
    setPreview(compressed); setImgData(compressed);
  }, []);

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (f) processFile(f);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault(); setDragOver(false);
    const f = e.dataTransfer.files?.[0]; if (f) processFile(f);
  };

  const extract = async () => {
    if (!imageData) return;
    setLoading(true); setError(null);
    try {
      setStep('Analyzing receipt…');
      const res  = await fetch('/api/extract', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageData }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Extraction failed');
      setForm({
        merchant_name: data.merchant_name  ?? '',
        date:          data.date           ?? '',
        total_amount:  String(data.total_amount ?? ''),
        currency:      data.currency       ?? 'MYR',
        category:      (data.category      ?? 'Others') as Category,
        items: Array.isArray(data.items) ? data.items.map((it: Partial<LineItem>) => ({
          name:        it.name              ?? '',
          code:        String(it.code       ?? ''),
          quantity:    String(it.quantity   ?? ''),
          unit:        it.unit              ?? '',
          unit_price:  String(it.unit_price ?? ''),
          total_price: String(it.total_price ?? ''),
        })) : [],
      });
      setShowForm(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to extract. Please try again.');
    } finally {
      setLoading(false); setStep('');
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const prev = loadSubs();
    const next: Submission[] = [
      { ...form, id: Date.now(), submittedAt: new Date().toISOString() }, ...prev,
    ];
    saveSubs(next); setHistory(next); setSubmit(true);
  };

  const reset = () => {
    setPreview(null); setImgData(null); setForm(EMPTY);
    setShowForm(false); setSubmit(false); setError(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const deleteSubmission = (id: number) => {
    const next = history.filter(s => s.id !== id);
    saveSubs(next); setHistory(next);
  };

  const saveEdit = (updated: Submission) => {
    const next = history.map(s => s.id === updated.id ? updated : s);
    saveSubs(next); setHistory(next); setEditSub(null);
  };

  /* ── Computed ─────────────────────────────────────────────── */
  const stats     = calcStats(history);
  const budgetNum = parseFloat(budget) || 0;
  const pct       = budgetNum > 0 ? (stats.thisTotal / budgetNum) * 100 : 0;
  const currency  = history.find(s => s.currency)?.currency || 'MYR';

  /* ── Render ───────────────────────────────────────────────── */
  return (
    <div className="min-h-dvh bg-[#F8FAFC]">

      {/* Navbar */}
      <nav className="bg-white border-b border-[#E4E7EB] sticky top-0 z-20">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="w-8 h-8 bg-[#2563EB] rounded-lg flex items-center justify-center shadow-sm shrink-0">
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <span className="font-semibold text-[#1E3A5F] text-base tracking-tight">ReceiptAI</span>

          {/* Tabs */}
          <div className="ml-auto flex items-center gap-1 bg-[#F1F5F9] rounded-xl p-1">
            {(['extract', 'analytics'] as Tab[]).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer
                  ${tab === t
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#374151]'}`}>
                {t === 'extract' ? 'Extract' : (
                  <span className="flex items-center gap-1.5">
                    Analytics
                    {history.length > 0 && (
                      <span className="bg-[#2563EB] text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                        {history.length > 9 ? '9+' : history.length}
                      </span>
                    )}
                  </span>
                )}
              </button>
            ))}
          </div>

          <span className="hidden sm:inline text-xs bg-[#EFF6FF] text-[#2563EB] font-medium px-2.5 py-1 rounded-full border border-[#BFDBFE]">
            Groq Vision
          </span>
        </div>
      </nav>

      <main className="max-w-2xl mx-auto px-4 py-8">

        {/* ══ EXTRACT TAB ══════════════════════════════════════ */}
        {tab === 'extract' && (
          <>
            <div className="text-center mb-7">
              <h1 className="text-[1.75rem] font-bold text-[#0F172A] leading-tight">
                Extract Receipt Data Instantly
              </h1>
              <p className="text-[#64748B] mt-2 text-sm">
                Upload any receipt — AI reads items, totals, and categories for you
              </p>
            </div>

            {/* Upload card */}
            <div className="bg-white rounded-2xl border border-[#E4E7EB] shadow-sm overflow-hidden mb-4 animate-fade-in">
              <div className="p-6">
                <div
                  role="button" tabIndex={0} aria-label="Upload receipt image"
                  className={`relative border-2 border-dashed rounded-xl transition-all duration-200 cursor-pointer select-none
                    ${dragOver ? 'border-[#2563EB] bg-[#EFF6FF] scale-[0.99]'
                      : preview ? 'border-[#6EE7B7] bg-[#F0FDF4]'
                      : 'border-[#E4E7EB] hover:border-[#93C5FD] hover:bg-[#F8FAFC]'}`}
                  onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  onClick={() => fileRef.current?.click()}
                  onKeyDown={e => e.key === 'Enter' && fileRef.current?.click()}
                >
                  {preview ? (
                    <div className="relative p-3 group">
                      <img src={preview} alt="Uploaded receipt"
                        className="max-h-64 mx-auto rounded-lg object-contain" />
                      <div className="absolute inset-3 rounded-lg bg-black/40 opacity-0 group-hover:opacity-100
                        transition-opacity duration-200 flex items-center justify-center">
                        <span className="text-white text-sm font-semibold flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round"
                              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                          </svg>
                          Change Image
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="py-14 text-center px-6">
                      <div className="w-14 h-14 bg-[#EFF6FF] rounded-2xl flex items-center justify-center mx-auto mb-4">
                        <svg className="w-7 h-7 text-[#2563EB]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round"
                            d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                        </svg>
                      </div>
                      <p className="text-[#0F172A] font-semibold">Drop your receipt here</p>
                      <p className="text-[#94A3B8] text-sm mt-1">or click to browse files</p>
                      <p className="text-[#CBD5E1] text-xs mt-3">JPG · PNG · WEBP · HEIC</p>
                    </div>
                  )}
                </div>
                <input ref={fileRef} type="file" accept="image/*" onChange={onFile} className="hidden" />
              </div>

              {preview && !submitted && (
                <div className="px-6 pb-6 flex gap-3">
                  <button type="button" onClick={reset}
                    className="flex-1 h-11 border border-[#E4E7EB] rounded-xl text-[#64748B] text-sm font-medium
                      hover:bg-[#F1F5F9] hover:border-[#94A3B8] transition-all duration-150 cursor-pointer">
                    Remove
                  </button>
                  <button type="button" onClick={extract} disabled={loading}
                    className="flex-[3] h-11 bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF]
                      disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl text-sm font-semibold
                      transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer shadow-sm">
                    {loading ? (
                      <>
                        <svg className="animate-spin h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        <span className="truncate">{loadingStep}</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round"
                            d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                        </svg>
                        Analyze with AI
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Error */}
            {error && (
              <div className="flex items-start gap-3 bg-[#FEF2F2] border border-[#FECACA]
                rounded-xl px-4 py-3.5 mb-4 animate-fade-in">
                <svg className="w-5 h-5 text-[#DC2626] mt-0.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd"
                    d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                    clipRule="evenodd" />
                </svg>
                <p className="text-[#DC2626] text-sm font-medium">{error}</p>
              </div>
            )}

            {/* Extracted form */}
            {showForm && !submitted && (
              <div className="bg-white rounded-2xl border border-[#E4E7EB] shadow-sm overflow-hidden animate-fade-in">
                <div className="px-6 pt-5 pb-4 flex items-center gap-2.5 border-b border-[#F1F5F9]">
                  <span className="w-2 h-2 rounded-full bg-[#059669] animate-pulse" />
                  <h2 className="font-semibold text-[#0F172A] text-sm">Extracted Information</h2>
                  <span className="ml-auto text-xs text-[#94A3B8]">Review &amp; edit before submitting</span>
                </div>

                <form onSubmit={submit} className="p-6 space-y-5">
                  <Field label="Merchant Name" id="merchant_name"
                    value={form.merchant_name} onChange={v => setForm(f => ({ ...f, merchant_name: v }))}
                    placeholder="e.g. AEON Big" />
                  <Field label="Date" id="date" type="date"
                    value={form.date} onChange={v => setForm(f => ({ ...f, date: v }))} />
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Total Amount" id="total_amount"
                      value={form.total_amount} onChange={v => setForm(f => ({ ...f, total_amount: v }))}
                      placeholder="e.g. 24.90" />
                    <Field label="Currency" id="currency"
                      value={form.currency} onChange={v => setForm(f => ({ ...f, currency: v }))}
                      placeholder="MYR" />
                  </div>
                  <CatSelect value={form.category} onChange={v => setForm(f => ({ ...f, category: v }))} />
                  <div className="border-t border-[#F1F5F9]" />
                  <ItemsTable items={form.items} currency={form.currency} totalAmount={form.total_amount}
                    onChange={items => setForm(f => ({ ...f, items }))} />
                  <button type="submit"
                    className="w-full h-11 bg-[#059669] hover:bg-[#047857] active:bg-[#065F46]
                      text-white rounded-xl font-semibold text-sm transition-all duration-150
                      flex items-center justify-center gap-2 cursor-pointer shadow-sm">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                    Submit Receipt
                  </button>
                </form>
              </div>
            )}

            {/* Success */}
            {submitted && (
              <div className="bg-white rounded-2xl border border-[#D1FAE5] shadow-sm overflow-hidden animate-fade-in">
                <div className="p-8 text-center">
                  <div className="w-16 h-16 bg-[#D1FAE5] rounded-full flex items-center justify-center mx-auto mb-5">
                    <svg className="w-8 h-8 text-[#059669]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                  </div>
                  <h2 className="text-xl font-bold text-[#0F172A] mb-1">Receipt Submitted!</h2>
                  <p className="text-[#64748B] text-sm">Saved and added to your expense history.</p>
                </div>
                <div className="border-t border-[#E4E7EB] px-6 py-4 bg-[#F8FAFC] space-y-2.5">
                  {[
                    { label: 'Merchant',  value: form.merchant_name },
                    { label: 'Date',      value: form.date },
                    { label: 'Category',  value: form.category },
                    { label: 'Total',     value: [form.currency, form.total_amount].filter(Boolean).join(' ') },
                    { label: 'Items',     value: form.items.length > 0 ? `${form.items.length} line item${form.items.length !== 1 ? 's' : ''}` : '' },
                  ].filter(r => r.value).map(r => (
                    <div key={r.label} className="flex justify-between text-sm">
                      <span className="text-[#94A3B8]">{r.label}</span>
                      <span className="font-semibold text-[#0F172A]">{r.value}</span>
                    </div>
                  ))}
                </div>
                <div className="px-6 py-4 border-t border-[#E4E7EB] flex gap-3">
                  <button onClick={reset}
                    className="flex-1 h-10 border border-[#E4E7EB] rounded-xl text-[#64748B] text-sm font-medium
                      hover:bg-[#F1F5F9] cursor-pointer transition-all">
                    New receipt
                  </button>
                  <button onClick={() => setTab('analytics')}
                    className="flex-1 h-10 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-sm font-semibold
                      cursor-pointer transition-all shadow-sm">
                    View Analytics →
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* ══ ANALYTICS TAB ════════════════════════════════════ */}
        {tab === 'analytics' && (
          <div className="space-y-5 animate-fade-in">

            {/* Budget setting */}
            <div className="bg-white rounded-2xl border border-[#E4E7EB] shadow-sm p-5">
              <p className="text-sm font-semibold text-[#0F172A] mb-3">Monthly Budget</p>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#94A3B8] font-medium pointer-events-none">
                    {currency}
                  </span>
                  <input
                    type="number" min="0" step="0.01"
                    value={budgetInput}
                    onChange={e => setBudgetIn(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && saveBudget()}
                    placeholder="0.00"
                    className="w-full h-11 border border-[#E4E7EB] rounded-xl pl-12 pr-4 text-[#0F172A] text-sm
                      focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent
                      hover:border-[#94A3B8] transition-all bg-white" />
                </div>
                <button onClick={saveBudget}
                  className="h-11 px-5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-sm font-semibold
                    cursor-pointer transition-all shadow-sm shrink-0">
                  Set
                </button>
              </div>
              {budget && (
                <p className="text-xs text-[#94A3B8] mt-2">
                  Budget set to {currency} {parseFloat(budget).toFixed(2)} / month
                </p>
              )}
            </div>

            {/* Liquid circle + Month comparison */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Liquid circle */}
              <div className="bg-white rounded-2xl border border-[#E4E7EB] shadow-sm p-6 flex flex-col items-center">
                <p className="text-sm font-semibold text-[#0F172A] mb-1 self-start">This Month</p>
                <p className="text-xs text-[#94A3B8] mb-5 self-start">{monthLabel(stats.tm)}</p>
                {budgetNum > 0 ? (
                  <LiquidCircle pct={pct} amount={stats.thisTotal} budget={budgetNum} currency={currency} />
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-44 h-44 rounded-full border-2 border-dashed border-[#E4E7EB] flex flex-col items-center justify-center">
                      <p className="text-2xl font-bold text-[#0F172A] tabular-nums">
                        {currency} {stats.thisTotal.toFixed(2)}
                      </p>
                      <p className="text-xs text-[#94A3B8] mt-1">spent this month</p>
                    </div>
                    <p className="text-xs text-[#CBD5E1]">Set a budget to see the gauge</p>
                  </div>
                )}
              </div>

              {/* Month comparison */}
              <div className="bg-white rounded-2xl border border-[#E4E7EB] shadow-sm p-6">
                <MonthComparison
                  thisTotal={stats.thisTotal}
                  lastTotal={stats.lastTotal}
                  tm={stats.tm} lm={stats.lm}
                  currency={currency}
                />
              </div>
            </div>

            {/* Category breakdown */}
            <div className="bg-white rounded-2xl border border-[#E4E7EB] shadow-sm overflow-hidden">
              <div className="px-6 pt-5 pb-4 flex items-center gap-2 border-b border-[#F1F5F9]">
                <p className="text-sm font-semibold text-[#0F172A]">Spending by Category</p>
                <span className="text-xs text-[#94A3B8] ml-auto">{monthLabel(stats.tm)}</span>
              </div>
              <div className="px-6 py-5">
                <CategoryBreakdown
                  catTotals={stats.catTotals}
                  total={stats.thisTotal}
                  currency={currency}
                />
              </div>
            </div>

            {/* History */}
            <div className="bg-white rounded-2xl border border-[#E4E7EB] shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-[#F1F5F9] flex items-center gap-2">
                <p className="text-sm font-semibold text-[#0F172A]">All Submissions</p>
                {history.length > 0 && (
                  <span className="text-xs bg-[#EFF6FF] text-[#2563EB] font-medium px-2 py-0.5 rounded-full border border-[#BFDBFE]">
                    {history.length}
                  </span>
                )}
              </div>
              <HistoryList history={history} onEdit={setEditSub} onDelete={deleteSubmission} />
            </div>
          </div>
        )}

        <p className="text-center text-[#CBD5E1] text-xs mt-10">
          All data is stored locally in your browser only.
        </p>
      </main>

      {/* Edit modal */}
      {editSub && <EditModal sub={editSub} onSave={saveEdit} onClose={() => setEditSub(null)} />}
    </div>
  );
}
