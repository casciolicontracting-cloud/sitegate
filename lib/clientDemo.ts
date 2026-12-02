// Client tab (budget, quotes, stakeholders) and Demo tab (disconnects, water meter,
// sanitary scope) — defaults, labels and totals. Pure functions only; the UI is in
// components/ClientView.tsx and components/DemoView.tsx. Stored on projects.client / projects.demo.

import type { ClientInfo, DemoInfo, DemoStatus, Disconnect, MeterReturn, QuoteItem, QuoteStatus, SewerScope } from './types';

export const QUOTE_STATUS: Array<[QuoteStatus, string]> = [
  ['estimate', 'Estimate'], ['quoted', 'Quoted'], ['approved', 'Approved'], ['ordered', 'Ordered'], ['paid', 'Paid'], ['declined', 'Declined'],
];
export const QUOTE_LABEL = Object.fromEntries(QUOTE_STATUS) as Record<QuoteStatus, string>;
export const QUOTE_TONE: Record<QuoteStatus, string> = { estimate: 'lock', quoted: 'blue', approved: 'go', ordered: 'warn', paid: 'ok', declined: 'lock' };

export const QUOTE_CATEGORIES = [
  'Permits & fees', 'Demolition & site work', 'Excavation & foundation', 'Framing & lumber', 'Roofing', 'Windows & doors',
  'Exterior cladding', 'Plumbing & fixtures', 'Electrical & lighting', 'HVAC', 'Insulation & drywall', 'Cabinetry & millwork',
  'Countertops', 'Tile', 'Flooring', 'Stairs & railings', 'Trim & interior doors', 'Paint', 'Appliances', 'Landscaping & hardscape',
  'Allowances', 'Contingency', 'Other',
];

export const STAKEHOLDER_ROLES = [
  'Client / owner', 'Co-owner / spouse', 'Architect / designer', 'Interior designer', 'Structural engineer', 'Lender / bank',
  'Lawyer', 'Realtor', 'Project manager', 'Neighbour', 'Other',
];

export function normalizeClient(c: Partial<ClientInfo> | null | undefined): ClientInfo {
  return {
    budget: typeof c?.budget === 'number' ? c.budget : null,
    notes: c?.notes || '',
    stakeholders: c?.stakeholders || [],
    quotes: (c?.quotes || []).map((q) => ({ ...q, files: q.files || [], status: q.status || 'estimate' })),
    files: c?.files || [],
  };
}

/** Totals for the budget summary. Declined lines count nowhere. */
export function budgetTotals(c: ClientInfo) {
  const sum = (f: (q: QuoteItem) => boolean) => c.quotes.filter(f).reduce((n, q) => n + (q.amount || 0), 0);
  const committed = sum((q) => ['approved', 'ordered', 'paid'].includes(q.status));
  return {
    quoted: sum((q) => q.status !== 'declined'),
    committed,
    paid: sum((q) => q.status === 'paid'),
    remaining: c.budget == null ? null : c.budget - committed,
    awaiting: c.quotes.filter((q) => q.status === 'estimate' || q.status === 'quoted').length,
  };
}

/** Parse "$12,450.00" or "12450" into a number; blank is null. */
export function parseMoney(s: string): number | null {
  const n = parseFloat(s.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

// ---- Demo ------------------------------------------------------------------
export const DEMO_STATUS: Array<[DemoStatus, string]> = [
  ['todo', 'To do'], ['requested', 'Requested'], ['scheduled', 'Scheduled'], ['done', 'Done'], ['na', 'N/A'],
];
export const DEMO_LABEL = Object.fromEntries(DEMO_STATUS) as Record<DemoStatus, string>;
export const DEMO_TONE: Record<DemoStatus, string> = { todo: 'lock', requested: 'go', scheduled: 'blue', done: 'ok', na: 'lock' };

/** The usual services to disconnect or cap before a demolition permit and demo. */
export const DEFAULT_DISCONNECTS: Array<{ id: string; service: string; hint: string }> = [
  { id: 'hydro', service: 'Hydro (electrical)', hint: 'e.g. Alectra Utilities — remove meter and drop' },
  { id: 'gas', service: 'Gas', hint: 'e.g. Enbridge Gas — meter removed, line cut and capped' },
  { id: 'water', service: 'Water', hint: 'City water — shut off at curb stop' },
  { id: 'sanitary', service: 'Sanitary sewer', hint: 'Cap at property line or keep for re-use' },
  { id: 'storm', service: 'Storm / downspouts', hint: 'Cap storm connection if present' },
  { id: 'telecom', service: 'Phone, cable, internet', hint: 'e.g. Bell, Rogers, Cogeco — remove drops' },
];
export const disconnectHint = (id: string) => DEFAULT_DISCONNECTS.find((d) => d.id === id)?.hint || '';

export const METER_STATUS: Array<[MeterReturn['status'], string]> = [
  ['todo', 'To do'], ['removed', 'Removed'], ['returned', 'Returned'], ['na', 'N/A'],
];
export const SEWER_CONDITION: Array<[NonNullable<SewerScope['condition']>, string]> = [
  ['unknown', 'Not scoped'], ['good', 'Good — re-use'], ['repair', 'Needs repair'], ['replace', 'Replace'],
];

/** Contact roles that belong on the Demo tab (the same contacts show on the Contacts tab). */
export const DEMO_ROLES = [
  'Demolition contractor', 'Hydro utility', 'Gas utility', 'Water & sewer (municipal)', 'Telecom provider',
  'Municipal building department', 'Municipal building inspector', 'Excavator', 'Plumber', 'Septic installer',
];

export function normalizeDemo(d: Partial<DemoInfo> | null | undefined): DemoInfo {
  const saved = d?.disconnects || [];
  const disconnects: Disconnect[] = [
    ...DEFAULT_DISCONNECTS.map((x) => saved.find((s) => s.id === x.id) || { id: x.id, service: x.service, status: 'todo' as DemoStatus, files: [] }),
    ...saved.filter((s) => !DEFAULT_DISCONNECTS.some((x) => x.id === s.id)),
  ].map((s) => ({ ...s, files: s.files || [] }));
  return {
    disconnects,
    meter: { status: 'todo', ...(d?.meter || {}), files: d?.meter?.files || [] },
    sewer: { condition: 'unknown', ...(d?.sewer || {}), files: d?.sewer?.files || [] },
  };
}

export function demoProgress(d: DemoInfo) {
  const needed = d.disconnects.filter((x) => x.status !== 'na');
  const done = needed.filter((x) => x.status === 'done').length;
  const meterDone = d.meter.status === 'returned' || d.meter.status === 'na';
  const scoped = d.sewer.condition && d.sewer.condition !== 'unknown';
  return { done, total: needed.length, meterDone, scoped: !!scoped, allClear: done === needed.length && meterDone };
}
