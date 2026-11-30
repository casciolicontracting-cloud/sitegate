// Trade icons for drawing pins and the markup toolbar. Each trade in TRADES gets a colour,
// a short label and a simple line icon (24 × 24, drawn with the current text colour).

import { TRADES } from './template';

interface TradeIcon { color: string; short: string; d: string }

const I = (color: string, short: string, d: string): TradeIcon => ({ color, short, d });

export const TRADE_ICON: Record<string, TradeIcon> = {
  'General contractor': I('#475569', 'GC', 'M3 18h18M5 18v-3a7 7 0 0 1 14 0v3M12 8V5M9 9.5V7M15 9.5V7'),
  'Surveyor': I('#0f766e', 'Survey', 'M12 3v4M12 17v4M3 12h4M17 12h4M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0'),
  'Excavator': I('#a16207', 'Excav', 'M3 19h12M4 19v-4h8l3-6 5 2-2 4h-3M15 9l-3 6'),
  'Concrete / foundation': I('#57534e', 'Concrete', 'M3 20h18M5 20V10h14v10M5 14h14M9 10v4M15 14v6'),
  'Waterproofing': I('#0369a1', 'Waterproof', 'M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z'),
  'Framer': I('#b45309', 'Framing', 'M14 4l6 6-3 3-6-6zM11 7L3 15l3 3 8-8M6 18l-2 2'),
  'Roofer': I('#9f1239', 'Roof', 'M2 13L12 4l10 9M5 11v8h14v-8'),
  'Windows & doors': I('#0284c7', 'Windows', 'M5 3h14v18H5zM12 3v18M5 12h14'),
  'HVAC': I('#0891b2', 'HVAC', 'M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M12 10c0-4 1-7 4-7 0 3-2 5-4 7zM14 12c4 0 7 1 7 4-3 0-5-2-7-4zM12 14c0 4-1 7-4 7 0-3 2-5 4-7zM10 12c-4 0-7-1-7-4 3 0 5 2 7 4z'),
  'Plumber': I('#1d4ed8', 'Plumbing', 'M4 8h7a3 3 0 0 1 3 3v9M4 5v6M14 20h4M20 4l-3 3M17 4h3v3'),
  'Electrician': I('#ca8a04', 'Electrical', 'M13 2L5 14h6l-1 8 8-12h-6z'),
  'Gas fitter': I('#ea580c', 'Gas', 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z'),
  'Insulation': I('#db2777', 'Insul', 'M3 6c3-3 6 3 9 0s6 3 9 0M3 12c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0'),
  'Drywall': I('#64748b', 'Drywall', 'M4 4h16v16H4zM4 9h16M9 9v11'),
  'Masonry': I('#b91c1c', 'Masonry', 'M3 5h18v14H3zM3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19'),
  'Stucco': I('#a8a29e', 'Stucco', 'M4 15l8-8 8 8zM12 7V3M8 19h8'),
  'Siding': I('#15803d', 'Siding', 'M3 6h18M3 10h18M3 14h18M3 18h18'),
  'Metal work (soffit, fascia, eaves)': I('#4b5563', 'Eaves', 'M3 7h18v3a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM17 13v8'),
  'Stairs & railings': I('#7c3aed', 'Stairs', 'M3 20h5v-5h5v-5h5V5h3'),
  'Tile': I('#0d9488', 'Tile', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'),
  'Cabinets & counters': I('#92400e', 'Cabinets', 'M3 8h18M4 8v12h16V8M12 8v12M10 13v2M14 13v2M3 5h18v3'),
  'Flooring': I('#78350f', 'Flooring', 'M3 7h18M3 12h18M3 17h18M9 7v5M16 12v5M6 17v4M13 3v4'),
  'Trim & doors': I('#6d28d9', 'Trim', 'M6 21V3h12v18M3 21h18M15 12h.01'),
  'Painter': I('#c026d3', 'Paint', 'M4 4h13v5H4zM17 6h3v6h-8v3M11 15h2v6h-2z'),
  'Landscaping / grading': I('#16a34a', 'Landscape', 'M12 21v-6M12 15a5 5 0 1 0-0.01 0M12 15l-3-3M12 13l2-2'),
  'Septic installer': I('#4d7c0f', 'Septic', 'M3 9h18v9H3zM7 9V6h4v3M3 13h18'),
  'Energy advisor': I('#65a30d', 'Energy', 'M5 19c0-9 6-14 15-14 0 9-5 14-14 14M5 19l7-7'),
  'Engineer': I('#334155', 'Engineer', 'M3 21L21 3v18zM8 21v-2M12 21v-3M16 21v-2M15 15h2v2'),
  'Municipal building inspector': I('#1e3a8a', 'Building insp', 'M8 4h8v3H8zM6 5H5v16h14V5h-1M9 14l2 2 4-4'),
  'ESA inspector': I('#a16207', 'ESA', 'M8 4h8v3H8zM6 5H5v16h14V5h-1M13 10l-3 4h4l-3 4'),
  'Designer / architect': I('#2563eb', 'Designer', 'M4 20l4-1 11-11-3-3L5 16zM14 7l3 3'),
  'Owner': I('#0f172a', 'Owner', 'M12 8m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 20a7 7 0 0 1 14 0'),
};

const FALLBACK = I('#6b7280', 'General', 'M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0');

export const tradeIcon = (trade: string | null | undefined) => (trade && TRADE_ICON[trade]) || FALLBACK;

/** Every trade with an icon, in the template's order. */
export const ICON_TRADES = TRADES.filter((t) => TRADE_ICON[t]);

export function TradeGlyph({ trade, size = 18 }: { trade: string | null | undefined; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={tradeIcon(trade).d} />
    </svg>
  );
}

/** A trade icon in its colour circle: the pin face, and the chips in the toolbar. */
export function TradeBadge({ trade, size = 28 }: { trade: string | null | undefined; size?: number }) {
  return (
    <span className="trade-badge" style={{ width: size, height: size, background: tradeIcon(trade).color }} title={trade || 'No trade'}>
      <TradeGlyph trade={trade} size={Math.round(size * 0.62)} />
    </span>
  );
}
