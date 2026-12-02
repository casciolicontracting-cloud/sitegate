'use client';

// Client tab: budget and quotes (with the quote documents), budget documents,
// stakeholders and client notes. Saved on projects.client (migration 0008).

import { useState } from 'react';
import { budgetTotals, normalizeClient, parseMoney, QUOTE_CATEGORIES, QUOTE_LABEL, QUOTE_STATUS, QUOTE_TONE, STAKEHOLDER_ROLES } from '@/lib/clientDemo';
import { newId } from '@/lib/supabase';
import type { ProjectStore } from '@/lib/useProject';
import type { ClientInfo, QuoteItem, Stakeholder } from '@/lib/types';
import { FileList, Fold, money, toast, toastError } from './ui';

export function ClientView({ store }: { store: ProjectStore }) {
  const { data } = store;
  const [adding, setAdding] = useState<'quote' | 'person' | null>(null);
  if (!data) return null;
  const c = normalizeClient(data.project.client);
  const tot = budgetTotals(c);
  const pid = data.project.id;
  const save = (next: Partial<ClientInfo>) => store.updateProject({ client: { ...c, ...next } });

  const byCat = new Map<string, QuoteItem[]>();
  c.quotes.forEach((q) => byCat.set(q.category || 'Other', [...(byCat.get(q.category || 'Other') || []), q]));
  const cats = [...byCat.keys()].sort((a, b) => (QUOTE_CATEGORIES.indexOf(a) + 1 || 99) - (QUOTE_CATEGORIES.indexOf(b) + 1 || 99));

  return (
    <div className="stack-lg">
      <header className="page-head">
        <span className="label">{data.project.owner_name || 'Client'}</span>
        <h1>Client relations</h1>
      </header>

      <div className="stats">
        <BudgetStat value={c.budget} onSave={(budget) => save({ budget })} />
        <div className="stat"><span className="label">Quoted</span><b>{money(tot.quoted)}</b><span className="small muted">{tot.awaiting} awaiting approval</span></div>
        <div className="stat"><span className="label">Committed</span><b>{money(tot.committed)}</b><span className="small muted">approved, ordered or paid</span></div>
        <div className={`stat${tot.remaining != null && tot.remaining < 0 ? ' alert' : ''}`}>
          <span className="label">{tot.remaining != null && tot.remaining < 0 ? 'Over budget' : 'Remaining'}</span>
          <b>{tot.remaining == null ? '—' : money(Math.abs(tot.remaining))}</b>
          <span className="small muted">{money(tot.paid)} paid to date</span>
        </div>
      </div>

      <section className="stack">
        <div className="section-head">
          <h2>Budget &amp; quotes</h2>
          {adding !== 'quote' && <button className="btn btn-sm" onClick={() => setAdding('quote')}>+ Add line</button>}
        </div>
        {adding === 'quote' && (
          <QuoteForm pid={pid} onCancel={() => setAdding(null)}
            onSave={async (q) => { await save({ quotes: [...c.quotes, q] }); setAdding(null); toast('Line added.'); }} />
        )}
        {c.quotes.length === 0 && adding !== 'quote' && (
          <div className="empty panel-box">No budget lines yet. Add materials and scope items with their quotes, then attach the quote documents.</div>
        )}
        {cats.map((cat) => (
          <div key={cat} className="stack" style={{ gap: 6 }}>
            <div className="row between cat-head">
              <span className="label">{cat}</span>
              <span className="small muted num">{money(byCat.get(cat)!.filter((q) => q.status !== 'declined').reduce((n, q) => n + (q.amount || 0), 0))}</span>
            </div>
            <div className="fold-list">
              {byCat.get(cat)!.map((q) => (
                <Fold key={q.id}
                  title={<><span className="t">{q.item || 'Untitled'}</span>{q.supplier && <span className="s">{q.supplier}</span>}</>}
                  meta={<><span className={`pill ${QUOTE_TONE[q.status]}`}>{QUOTE_LABEL[q.status]}</span><span className="num amt">{money(q.amount)}</span>{q.files.length > 0 && <span className="file-count" title="Attached files">{q.files.length}</span>}</>}>
                  <QuoteForm pid={pid} initial={q}
                    onSave={async (next) => { await save({ quotes: c.quotes.map((x) => (x.id === q.id ? next : x)) }); toast('Saved.'); }}
                    onFiles={(files) => save({ quotes: c.quotes.map((x) => (x.id === q.id ? { ...x, files } : x)) })}
                    onDelete={async () => {
                      if (q.files.length && !window.confirm('Remove this line? Its attached files stay in storage until removed from the line first.')) return;
                      await save({ quotes: c.quotes.filter((x) => x.id !== q.id) });
                    }} />
                </Fold>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="stack">
        <h2>Budget documents</h2>
        <p className="small muted">Contract, master quote, allowance schedule, change orders.</p>
        <FileList files={c.files} folder={`${pid}/client/docs`} onChange={(files) => save({ files })} empty="No documents yet." />
      </section>

      <section className="stack">
        <div className="section-head">
          <h2>Stakeholders</h2>
          {adding !== 'person' && <button className="btn btn-sm" onClick={() => setAdding('person')}>+ Add person</button>}
        </div>
        {adding === 'person' && (
          <PersonForm onCancel={() => setAdding(null)}
            onSave={async (p) => { await save({ stakeholders: [...c.stakeholders, p] }); setAdding(null); }} />
        )}
        {c.stakeholders.length === 0 && adding !== 'person' && <div className="empty panel-box">Add the client, spouse, designer, lender and anyone else with a say in the build.</div>}
        {c.stakeholders.length > 0 && (
          <div className="fold-list">
            {c.stakeholders.map((p) => (
              <Fold key={p.id}
                title={<><span className="t">{p.name}</span><span className="s">{[p.role, p.company].filter(Boolean).join(' · ')}</span></>}
                meta={<span className="row" style={{ gap: 6 }} onClick={(e) => e.stopPropagation()}>
                  {p.phone && <a className="btn btn-sm btn-quiet" href={`tel:${p.phone}`}>Call</a>}
                  {p.email && <a className="btn btn-sm btn-quiet" href={`mailto:${p.email}`}>Email</a>}
                </span>}>
                <PersonForm initial={p}
                  onSave={async (next) => { await save({ stakeholders: c.stakeholders.map((x) => (x.id === p.id ? next : x)) }); toast('Saved.'); }}
                  onDelete={() => save({ stakeholders: c.stakeholders.filter((x) => x.id !== p.id) })} />
              </Fold>
            ))}
          </div>
        )}
      </section>

      <section className="stack">
        <h2>Client notes</h2>
        <NotesBox id="client-notes" value={c.notes} onSave={(notes) => save({ notes })} />
      </section>
    </div>
  );
}

function BudgetStat({ value, onSave }: { value: number | null; onSave: (v: number | null) => Promise<void> }) {
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState('');
  if (edit) {
    return (
      <form className="stat stack" style={{ gap: 6 }} onSubmit={(e) => { e.preventDefault(); onSave(parseMoney(text)).then(() => setEdit(false)).catch(toastError); }}>
        <span className="label">Budget</span>
        <input id="client-budget" type="text" inputMode="decimal" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. 1,250,000" />
        <div className="row" style={{ gap: 6 }}><button className="btn btn-sm btn-primary">Save</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => setEdit(false)}>Cancel</button></div>
      </form>
    );
  }
  return (
    <button type="button" className="stat stat-edit" onClick={() => { setText(value == null ? '' : String(value)); setEdit(true); }}>
      <span className="label">Budget</span><b>{money(value)}</b><span className="small muted">{value == null ? 'Tap to set' : 'Contract or target · edit'}</span>
    </button>
  );
}

function QuoteForm({ pid, initial, onSave, onCancel, onDelete, onFiles }: {
  pid: string; initial?: QuoteItem; onSave: (q: QuoteItem) => Promise<void>; onCancel?: () => void;
  onDelete?: () => Promise<void>; onFiles?: (files: QuoteItem['files']) => Promise<void>;
}) {
  const [q, setQ] = useState<QuoteItem>(initial || { id: newId(), category: '', item: '', supplier: '', amount: null, status: 'estimate', notes: '', files: [] });
  const [amt, setAmt] = useState(initial?.amount != null ? String(initial.amount) : '');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof QuoteItem) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setQ({ ...q, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!q.item.trim()) return toast('Name the material or item.', true);
    setBusy(true);
    try { await onSave({ ...q, files: initial?.files || q.files, item: q.item.trim(), category: q.category.trim() || 'Other', amount: parseMoney(amt) }); } catch (err) { toastError(err); } finally { setBusy(false); }
  }
  return (
    <form className={initial ? 'stack' : 'panel-box stack'} onSubmit={submit}>
      <div className="form-grid">
        <label className="field"><span>Item / material</span><input id={`q-item-${q.id}`} type="text" value={q.item} onChange={set('item')} placeholder="e.g. Engineered oak flooring" /></label>
        <label className="field"><span>Category</span>
          <input id={`q-cat-${q.id}`} type="text" list="quote-cats" value={q.category} onChange={set('category')} placeholder="Choose or type" />
        </label>
        <label className="field"><span>Supplier / trade</span><input id={`q-sup-${q.id}`} type="text" value={q.supplier || ''} onChange={set('supplier')} /></label>
        <label className="field"><span>Amount (CAD)</span><input id={`q-amt-${q.id}`} type="text" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="0" /></label>
      </div>
      <datalist id="quote-cats">{QUOTE_CATEGORIES.map((x) => <option key={x} value={x} />)}</datalist>
      <div className="field"><span>Status</span>
        <div className="toggles">
          {QUOTE_STATUS.map(([k, label]) => <button key={k} type="button" aria-pressed={q.status === k} onClick={() => setQ({ ...q, status: k })}>{label}</button>)}
        </div>
      </div>
      <label className="field"><span>Notes</span><textarea id={`q-notes-${q.id}`} value={q.notes || ''} onChange={set('notes')} placeholder="Lead time, inclusions, quote expiry…" /></label>
      {initial && onFiles && (
        <div className="field"><span>Quote documents</span>
          <FileList files={initial.files} folder={`${pid}/client/quotes/${q.id}`} onChange={onFiles} label="Attach quote" />
        </div>
      )}
      <div className="row">
        <button className="btn btn-primary" disabled={busy}>{initial ? 'Save' : 'Add line'}</button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
        {onDelete && <button type="button" className="btn btn-ghost btn-danger-text" style={{ marginLeft: 'auto' }} onClick={() => onDelete().catch(toastError)}>Remove</button>}
      </div>
      {!initial && <p className="small muted">Save the line, then open it to attach the quote.</p>}
    </form>
  );
}

function PersonForm({ initial, onSave, onCancel, onDelete }: {
  initial?: Stakeholder; onSave: (p: Stakeholder) => Promise<void>; onCancel?: () => void; onDelete?: () => Promise<void>;
}) {
  const [p, setP] = useState<Stakeholder>(initial || { id: newId(), role: 'Client / owner', name: '', company: '', phone: '', email: '', notes: '' });
  const set = (k: keyof Stakeholder) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setP({ ...p, [k]: e.target.value });
  return (
    <form className={initial ? 'stack' : 'panel-box stack'} onSubmit={(e) => { e.preventDefault(); if (!p.name.trim()) return toast('Add a name.', true); onSave({ ...p, name: p.name.trim() }).catch(toastError); }}>
      <div className="form-grid">
        <label className="field"><span>Name</span><input id={`s-name-${p.id}`} type="text" value={p.name} onChange={set('name')} /></label>
        <label className="field"><span>Role</span>
          <select id={`s-role-${p.id}`} value={p.role} onChange={set('role')}>{STAKEHOLDER_ROLES.map((r) => <option key={r}>{r}</option>)}{!STAKEHOLDER_ROLES.includes(p.role) && <option>{p.role}</option>}</select>
        </label>
        <label className="field"><span>Company</span><input id={`s-co-${p.id}`} type="text" value={p.company || ''} onChange={set('company')} /></label>
        <label className="field"><span>Phone</span><input id={`s-phone-${p.id}`} type="tel" value={p.phone || ''} onChange={set('phone')} /></label>
        <label className="field"><span>Email</span><input id={`s-email-${p.id}`} type="email" value={p.email || ''} onChange={set('email')} /></label>
        <label className="field"><span>Notes</span><input id={`s-notes-${p.id}`} type="text" value={p.notes || ''} onChange={set('notes')} placeholder="Decision maker, preferred contact…" /></label>
      </div>
      <div className="row">
        <button className="btn btn-primary">{initial ? 'Save' : 'Add person'}</button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
        {onDelete && <button type="button" className="btn btn-ghost btn-danger-text" style={{ marginLeft: 'auto' }} onClick={() => onDelete().catch(toastError)}>Remove</button>}
      </div>
    </form>
  );
}

export function NotesBox({ id, value, onSave, placeholder }: { id: string; value: string; onSave: (v: string) => Promise<void>; placeholder?: string }) {
  const [text, setText] = useState(value);
  const dirty = text !== value;
  return (
    <div className="stack" style={{ gap: 6 }}>
      <textarea id={id} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder || 'Preferences, decisions, how they like to be updated…'} />
      {dirty && <div className="row"><button className="btn btn-sm btn-primary" onClick={() => onSave(text).then(() => toast('Saved.')).catch(toastError)}>Save notes</button><button className="btn btn-sm btn-ghost" onClick={() => setText(value)}>Undo</button></div>}
    </div>
  );
}
