'use client';

// Full-screen sheet with pins. Notes, designer questions and deficiencies sit on the spot of
// the drawing they're about, shown with their trade's icon. The toolbar adds new pins, picks
// the trade, and hides or filters pins. Pin positions are fractions of the sheet, so they stay
// put at any zoom.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Box } from '@/lib/template';
import { TRADES } from '@/lib/template';
import { tradeIcon, TradeBadge, TradeGlyph } from '@/lib/tradeIcons';
import type { ProjectStore } from '@/lib/useProject';
import type { Deficiency, Note, Sheet } from '@/lib/types';
import { fmtDate, PhotoGrid, toast, toastError, useFileUrl } from './ui';

type Tool = 'view' | 'note' | 'question' | 'def';
export type PinRef = { kind: 'note' | 'def'; id: string };
type Pin = { ref: PinRef; x: number; y: number; trade: string | null; label: string; state: 'note' | 'open-q' | 'answered' | 'def-open' | 'def-fixed' | 'def-closed'; rev: string | null };

const TOOL_LABEL: Record<Tool, string> = { view: 'View', note: 'Note', question: 'Question', def: 'Deficiency' };
const HINT: Record<Exclude<Tool, 'view'>, string> = {
  note: 'Tap the drawing where the note applies.',
  question: 'Tap the spot the question is about.',
  def: 'Tap where the deficiency is.',
};

const isOpen = (p: Pin) => p.state === 'note' || p.state === 'open-q' || p.state === 'def-open' || p.state === 'def-fixed';

/** Pins on one sheet, from the project's notes and deficiencies. */
export function sheetPins(sheetId: string, notes: Note[], defs: Deficiency[]): Pin[] {
  const out: Pin[] = [];
  for (const n of notes) {
    if (n.sheet_id !== sheetId || n.pin_x == null || n.pin_y == null) continue;
    out.push({ ref: { kind: 'note', id: n.id }, x: n.pin_x, y: n.pin_y, trade: n.trade, label: n.body, rev: n.pin_rev || null,
      state: n.kind === 'question' ? (n.answer ? 'answered' : 'open-q') : 'note' });
  }
  for (const d of defs) {
    if (d.sheet_id !== sheetId || d.pin_x == null || d.pin_y == null) continue;
    out.push({ ref: { kind: 'def', id: d.id }, x: d.pin_x, y: d.pin_y, trade: d.trade, label: d.title, rev: d.pin_rev || null,
      state: d.status === 'closed' ? 'def-closed' : d.status === 'fixed' ? 'def-fixed' : 'def-open' });
  }
  return out;
}

/** Counts for a sheet card: open questions, notes, open deficiencies. */
export function pinCounts(sheetId: string, notes: Note[], defs: Deficiency[]) {
  const pins = sheetPins(sheetId, notes, defs);
  return {
    total: pins.length,
    questions: pins.filter((p) => p.state === 'open-q').length,
    notes: pins.filter((p) => p.state === 'note' || p.state === 'answered').length,
    defs: pins.filter((p) => p.state === 'def-open' || p.state === 'def-fixed').length,
  };
}

function PinFlag({ state }: { state: Pin['state'] }) {
  if (state === 'note') return null;
  const [cls, ch] = state === 'open-q' ? ['q', '?'] : state === 'answered' ? ['ok', '✓'] : state === 'def-closed' ? ['ok', '✓'] : state === 'def-fixed' ? ['warn', '!'] : ['bad', '!'];
  return <span className={`pin-flag ${cls}`} aria-hidden="true">{ch}</span>;
}

function stateLabel(s: Pin['state']) {
  return { note: 'Note', 'open-q': 'Open question', answered: 'Answered question', 'def-open': 'Open deficiency', 'def-fixed': 'Deficiency fixed, to verify', 'def-closed': 'Closed deficiency' }[s];
}

export function DrawingMarkup({ store, sheet, focus, select, trade: defaultTrade, taskKey, phaseKey, onOpenTask, onClose }: {
  store: ProjectStore;
  sheet: Sheet;
  focus?: Box;
  select?: PinRef | null;
  /** Trade preset for new pins (the task's trade when opened from a task). */
  trade?: string | null;
  taskKey?: string | null;
  phaseKey?: string | null;
  onOpenTask?: (key: string) => void;
  onClose: () => void;
}) {
  const { data, plan, userId } = store;
  const url = useFileUrl(sheet.image_path);
  const scroller = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(() => {
    if (select) return 2.5;
    if (!focus) return 1;
    return Math.min(6, Math.max(1, 0.9 / Math.max(focus[2] - focus[0], focus[3] - focus[1])));
  });
  const [tool, setTool] = useState<Tool>('view');
  const [trade, setTrade] = useState<string>(defaultTrade || 'General contractor');
  // Pins start hidden so the drawing reads clean; opening at a pin, or adding one, shows them.
  const [shown, setShown] = useState(!!select);
  const [openOnly, setOpenOnly] = useState(false);
  const [only, setOnly] = useState<Set<string>>(new Set()); // trades to show; empty = every trade
  const [pickTrade, setPickTrade] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [text, setText] = useState('');
  const [phase, setPhase] = useState(phaseKey || '');
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<PinRef | null>(select || null);
  const [moving, setMoving] = useState<PinRef | null>(null);
  const [answer, setAnswer] = useState('');
  const [answering, setAnswering] = useState(false);


  const pins = useMemo(() => (data ? sheetPins(sheet.id, data.notes, data.defs) : []), [data, sheet.id]);
  const tradesHere = useMemo(() => [...new Set(pins.map((p) => p.trade || ''))].sort((a, b) => TRADES.indexOf(a as never) - TRADES.indexOf(b as never)), [pins]);
  // The list follows the filters; the drawing also follows the show/hide switch.
  const listed = pins.filter((p) => (!openOnly || isOpen(p)) && (!only.size || only.has(p.trade || '')));
  const visible = shown ? listed : [];
  const hiddenCount = pins.length - listed.length;

  const close = useCallback(() => {
    if (draft) setDraft(null);
    else if (moving) setMoving(null);
    else if (selected) setSelected(null);
    else onClose();
  }, [draft, moving, selected, onClose]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [close]);

  // Scroll so a point on the sheet is in the middle of the screen.
  const centerOn = useCallback((x: number, y: number) => {
    const el = scroller.current, pg = page.current;
    if (!el || !pg) return;
    el.scrollLeft = x * pg.clientWidth - el.clientWidth / 2;
    el.scrollTop = y * pg.clientHeight - el.clientHeight / 2;
  }, []);

  const onImg = () => {
    const el = scroller.current, pg = page.current;
    if (!el || !pg) return;
    const p = select && pins.find((x) => x.ref.kind === select.kind && x.ref.id === select.id);
    if (p) centerOn(p.x, p.y);
    else if (focus) { el.scrollLeft = focus[0] * pg.clientWidth - 12; el.scrollTop = focus[1] * pg.clientHeight - 12; }
  };

  // Keep the middle of the view in place when zooming.
  function zoomTo(z: number) {
    const el = scroller.current, pg = page.current;
    const next = Math.min(6, Math.max(1, z));
    if (!el || !pg) return setZoom(next);
    const cx = (el.scrollLeft + el.clientWidth / 2) / pg.clientWidth;
    const cy = (el.scrollTop + el.clientHeight / 2) / pg.clientHeight;
    setZoom(next);
    requestAnimationFrame(() => centerOn(cx, cy));
  }

  if (!data || !plan) return null;
  const who = (id: string | null | undefined) => (id && data.profiles[id]?.full_name) || 'Team member';
  const note = selected?.kind === 'note' ? data.notes.find((n) => n.id === selected.id) : undefined;
  const def = selected?.kind === 'def' ? data.defs.find((d) => d.id === selected.id) : undefined;
  const selPin = selected && pins.find((p) => p.ref.kind === selected.kind && p.ref.id === selected.id);

  const pinFields = (x: number, y: number) => ({ sheet_id: sheet.id, pin_x: Math.round(x * 10000) / 10000, pin_y: Math.round(y * 10000) / 10000, pin_rev: sheet.revision || null });

  function tap(e: React.MouseEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    if (moving) {
      const save = moving.kind === 'note' ? store.updateNote(moving.id, pinFields(x, y)) : store.updateDef(moving.id, pinFields(x, y));
      save.then(() => toast('Pin moved.')).catch(toastError);
      setSelected(moving); setMoving(null);
      return;
    }
    if (tool === 'view') { setSelected(null); return; }
    setSelected(null);
    setDraft({ x, y });
    setShown(true);
  }

  async function saveDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!draft || !text.trim()) return toast(tool === 'def' ? 'Describe what’s wrong.' : 'Write the note or question first.', true);
    setSaving(true);
    try {
      const where = pinFields(draft.x, draft.y);
      if (tool === 'def') {
        await store.addDef({ title: text.trim(), trade, phase_key: phase || null, task_key: taskKey || null, status: 'open', ...where });
        store.log('deficiency_pinned', { sheet: sheet.number, trade });
      } else {
        await store.addNote({ kind: tool === 'question' ? 'question' : 'note', body: text.trim(), trade, task_key: taskKey || null, phase_key: phaseKey || null, answer: null, ...where });
        store.log(tool === 'question' ? 'question_pinned' : 'note_pinned', { sheet: sheet.number, trade });
      }
      toast(`${TOOL_LABEL[tool]} pinned to ${sheet.number || 'the sheet'}.`);
      setDraft(null); setText('');
    } catch (err) { toastError(err); } finally { setSaving(false); }
  }

  async function saveAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (!note || !answer.trim()) return;
    await store.updateNote(note.id, { answer: answer.trim(), answered_by: userId, answered_at: new Date().toISOString() }).catch(toastError);
    setAnswering(false); setAnswer('');
  }

  const unpin = (ref: PinRef) => {
    const blank = { sheet_id: null, pin_x: null, pin_y: null, pin_rev: null };
    (ref.kind === 'note' ? store.updateNote(ref.id, blank) : store.updateDef(ref.id, blank))
      .then(() => toast('Removed from the drawing. It’s still in the list.')).catch(toastError);
    setSelected(null);
  };
  const confirmRev = (ref: PinRef) => (ref.kind === 'note' ? store.updateNote(ref.id, { pin_rev: sheet.revision }) : store.updateDef(ref.id, { pin_rev: sheet.revision })).catch(toastError);
  const setDefStatus = (d: Deficiency, status: Deficiency['status']) => store.updateDef(d.id, {
    status, closed_at: status === 'closed' ? new Date().toISOString() : null, closed_by: status === 'closed' ? userId : null,
  }).catch(toastError);

  const revFlag = selPin?.rev && sheet.revision && selPin.rev !== sheet.revision && (
    <div className="notice warn small">
      Pinned on rev {selPin.rev}; this sheet is now rev {sheet.revision}. Check it’s still in the right spot.
      <button className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => confirmRev(selPin.ref)}>Still right</button>
    </div>
  );
  const pinActions = selPin && (
    <div className="row">
      <button className="btn btn-sm" onClick={() => { setMoving(selPin.ref); toast('Tap the new spot on the drawing.'); }}>Move pin</button>
      <button className="btn btn-sm btn-ghost" onClick={() => unpin(selPin.ref)}>Remove from drawing</button>
    </div>
  );
  const taskLink = (key: string | null | undefined) => key && plan.tasks[key] && onOpenTask && (
    <> · <button className="btn-link" onClick={() => onOpenTask(key)}>{plan.tasks[key].name}</button></>
  );

  return (
    <div className="viewer markup" role="dialog" aria-label={`${sheet.number} ${sheet.title}`}>
      <div className="viewer-bar">
        <strong className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {sheet.number} {sheet.title}{sheet.revision ? <span className="muted small"> · rev {sheet.revision}</span> : null}
        </strong>
        <button className="btn btn-sm" onClick={() => zoomTo(zoom / 1.5)} aria-label="Zoom out">−</button>
        <span className="num small">{Math.round(zoom * 100)}%</span>
        <button className="btn btn-sm" onClick={() => zoomTo(zoom * 1.5)} aria-label="Zoom in">+</button>
        <button className="btn btn-sm" onClick={onClose}>Close</button>
      </div>

      <div className="markup-tools" role="toolbar" aria-label="Drawing markup">
        <div className="toggles">
          {(Object.keys(TOOL_LABEL) as Tool[]).map((t) => (
            <button key={t} aria-pressed={tool === t} onClick={() => { setTool(t); setDraft(null); setMoving(null); }}>
              {t === 'view' ? '✋ ' : t === 'note' ? '✎ ' : t === 'question' ? '? ' : '! '}{TOOL_LABEL[t]}
            </button>
          ))}
        </div>
        <button className="btn btn-sm trade-pick" onClick={() => setPickTrade((v) => !v)} aria-expanded={pickTrade} aria-label={`Trade for new pins: ${trade}`}>
          <TradeBadge trade={trade} size={22} /> {tradeIcon(trade).short} ▾
        </button>
        <span className="grow" />
        <label className="switch">
          <input type="checkbox" role="switch" checked={shown} onChange={(e) => { setShown(e.target.checked); if (!e.target.checked) setSelected(null); }} />
          <span className="switch-track" aria-hidden="true"><span className="switch-knob" /></span>
          <span>Show pins{pins.length ? <span className="num"> ({pins.length})</span> : null}</span>
        </label>
        {shown && pins.length > 0 && (
          <label className="switch">
            <input type="checkbox" role="switch" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
            <span className="switch-track" aria-hidden="true"><span className="switch-knob" /></span>
            <span>Open only</span>
          </label>
        )}
        {tradesHere.length > 1 && <button className="btn btn-sm" aria-expanded={filterOpen} onClick={() => setFilterOpen((v) => !v)}>Trades{only.size ? ` (${only.size})` : ''}</button>}
        {pins.length > 0 && <button className="btn btn-sm" aria-expanded={listOpen} onClick={() => { setListOpen((v) => !v); setSelected(null); setDraft(null); }}>List <span className="num">{listed.length}</span></button>}
      </div>

      {pickTrade && (
        <div className="trade-grid" role="listbox" aria-label="Trade for new pins">
          {TRADES.map((t) => (
            <button key={t} role="option" aria-selected={t === trade} className={t === trade ? 'on' : ''} onClick={() => { setTrade(t); setPickTrade(false); }}>
              <TradeBadge trade={t} size={26} /><span>{t}</span>
            </button>
          ))}
        </div>
      )}
      {filterOpen && (
        <div className="markup-filter topic-chips">
          <button className={`chip ${!only.size ? 'on' : ''}`} onClick={() => setOnly(new Set())}>Every trade</button>
          {tradesHere.map((t) => {
            const on = only.has(t);
            return (
              <button key={t || 'none'} className={`chip ${on ? 'on' : ''}`} onClick={() => setOnly((cur) => { const n = new Set(cur); if (on) n.delete(t); else n.add(t); return n; })}>
                <span style={{ color: tradeIcon(t).color, display: 'inline-flex' }}><TradeGlyph trade={t} size={14} /></span> {t || 'No trade'} <span className="num">{pins.filter((p) => (p.trade || '') === t).length}</span>
              </button>
            );
          })}
        </div>
      )}
      {(tool !== 'view' || moving) && !draft && (
        <div className="markup-hint">{moving ? 'Tap the new spot for this pin.' : HINT[tool as Exclude<Tool, 'view'>]}{moving && <button className="btn-link" style={{ marginLeft: 8, color: 'inherit' }} onClick={() => setMoving(null)}>Cancel</button>}</div>
      )}

      <div className={`viewer-img${tool !== 'view' || moving ? ' adding' : ''}`} ref={scroller}>
        {url ? (
          <div className="markup-page" ref={page} style={{ width: `${zoom * 100}%` }} onClick={tap}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`${sheet.number} ${sheet.title}`} onLoad={onImg} draggable={false} />
            {visible.map((p) => {
              const on = selected?.kind === p.ref.kind && selected.id === p.ref.id;
              return (
                <button key={`${p.ref.kind}-${p.ref.id}`} type="button" className={`pin${on ? ' on' : ''}${p.state === 'def-closed' || p.state === 'answered' ? ' done' : ''}${moving && moving.id === p.ref.id ? ' moving' : ''}`}
                  style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                  aria-label={`${stateLabel(p.state)}, ${p.trade || 'no trade'}: ${p.label}`}
                  onClick={(e) => { e.stopPropagation(); if (moving) return; setDraft(null); setListOpen(false); setSelected(p.ref); setAnswering(false); }}>
                  <TradeBadge trade={p.trade} size={30} />
                  <PinFlag state={p.state} />
                </button>
              );
            })}
            {draft && <span className="pin draft" style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%` }}><TradeBadge trade={trade} size={30} /></span>}
          </div>
        ) : <p className="muted" style={{ padding: 20 }}>Loading sheet…</p>}
      </div>

      {draft && (
        <form className="markup-sheet stack" onSubmit={saveDraft}>
          <div className="row between">
            <strong>New {TOOL_LABEL[tool].toLowerCase()}</strong>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setDraft(null)}>Cancel</button>
          </div>
          <label className="field">
            <span>Trade</span>
            <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <TradeBadge trade={trade} size={30} />
              <select id="pin-trade" value={trade} onChange={(e) => setTrade(e.target.value)}>{TRADES.map((t) => <option key={t}>{t}</option>)}</select>
            </div>
          </label>
          <textarea id="pin-text" autoFocus value={text} onChange={(e) => setText(e.target.value)}
            placeholder={tool === 'question' ? 'Question for the designer, e.g. “Beam size at this opening isn’t shown. Confirm LVL?”' : tool === 'def' ? 'What’s wrong, e.g. “Missing hold-down at this corner”' : `Note for ${trade.toLowerCase()}`} />
          {tool === 'def' && (
            <label className="field"><span>Phase</span>
              <select id="pin-phase" value={phase} onChange={(e) => setPhase(e.target.value)}><option value="">Choose…</option>{plan.phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
          )}
          <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : `Pin ${TOOL_LABEL[tool].toLowerCase()}`}</button>
        </form>
      )}

      {note && selPin && (
        <div className="markup-sheet stack">
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
              <TradeBadge trade={note.trade} size={34} />
              <div className="stack" style={{ gap: 0 }}>
                <strong>{stateLabel(selPin.state)}</strong>
                <span className="small muted">{note.trade || 'No trade'} · {who(note.created_by)} · {fmtDate(note.created_at)}{taskLink(note.task_key)}</span>
              </div>
            </div>
            <button className="btn btn-sm btn-ghost" onClick={() => setSelected(null)} aria-label="Close">✕</button>
          </div>
          <p style={{ margin: 0 }}>{note.body}</p>
          {revFlag}
          {note.kind === 'question' && (note.answer && !answering ? (
            <div className="answer">
              <strong>Answer</strong> <span className="small muted">{note.answered_at ? `· ${who(note.answered_by)} · ${fmtDate(note.answered_at)}` : ''}</span>
              <p style={{ margin: '4px 0 0' }}>{note.answer}</p>
              <button className="btn-link small" onClick={() => { setAnswering(true); setAnswer(note.answer || ''); }}>Edit answer</button>
            </div>
          ) : answering ? (
            <form className="stack" style={{ gap: 8 }} onSubmit={saveAnswer}>
              <textarea id="pin-answer" autoFocus value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Designer’s answer" />
              <div className="row"><button className="btn btn-sm btn-primary">Save answer</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => setAnswering(false)}>Cancel</button></div>
            </form>
          ) : <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => { setAnswering(true); setAnswer(''); }}>Record answer</button>)}
          <div className="row between">
            {pinActions}
            <button className="btn btn-sm btn-danger" onClick={() => {
              if (!window.confirm(`Delete this ${note.kind === 'question' ? 'question' : 'note'}? This can’t be undone.`)) return;
              store.deleteNote(note.id).then(() => toast('Deleted.')).catch(toastError); setSelected(null);
            }}>Delete</button>
          </div>
        </div>
      )}

      {def && selPin && (
        <div className="markup-sheet stack">
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
              <TradeBadge trade={def.trade} size={34} />
              <div className="stack" style={{ gap: 0 }}>
                <strong>{stateLabel(selPin.state)}</strong>
                <span className="small muted">{[def.trade || 'No trade', def.phase_key && plan.byPhase[def.phase_key]?.name, `logged ${fmtDate(def.created_at)}`].filter(Boolean).join(' · ')}{taskLink(def.task_key)}</span>
              </div>
            </div>
            <button className="btn btn-sm btn-ghost" onClick={() => setSelected(null)} aria-label="Close">✕</button>
          </div>
          <p style={{ margin: 0 }}>{def.title}</p>
          {revFlag}
          <PhotoGrid small paths={def.photos || []} title={`Deficiency: ${def.title}`} onAdd={(f) => store.addDefPhotos(def.id, f)} onDelete={(p) => store.deleteDefPhoto(def.id, p)} />
          <div className="row">
            {def.status === 'open' && <button className="btn btn-sm" onClick={() => setDefStatus(def, 'fixed')}>Mark fixed</button>}
            {def.status === 'fixed' && <><button className="btn btn-sm btn-ok" onClick={() => setDefStatus(def, 'closed')}>Verify and close</button><button className="btn btn-sm" onClick={() => setDefStatus(def, 'open')}>Not fixed</button></>}
            {def.status === 'closed' && <button className="btn btn-sm btn-ghost" onClick={() => setDefStatus(def, 'open')}>Reopen</button>}
          </div>
          {pinActions}
        </div>
      )}

      {listOpen && !draft && !selected && (
        <div className="markup-sheet stack" style={{ gap: 6 }}>
          <div className="row between"><strong>On this sheet</strong><button className="btn btn-sm btn-ghost" onClick={() => setListOpen(false)}>✕</button></div>
          {hiddenCount > 0 && <span className="small muted">{hiddenCount} hidden by the filters above.</span>}
          <div className="pin-list">
            {listed.map((p) => (
              <button key={`${p.ref.kind}-${p.ref.id}`} className="pin-row" onClick={() => { setListOpen(false); setShown(true); setSelected(p.ref); if (zoom < 2) setZoom(2.5); requestAnimationFrame(() => centerOn(p.x, p.y)); }}>
                <span className="pin static"><TradeBadge trade={p.trade} size={26} /><PinFlag state={p.state} /></span>
                <span className="grow stack" style={{ gap: 0, textAlign: 'left' }}>
                  <span className="small muted">{stateLabel(p.state)} · {p.trade || 'No trade'}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.label}</span>
                </span>
              </button>
            ))}
            {listed.length === 0 && <span className="small muted">Nothing to show.</span>}
          </div>
        </div>
      )}
    </div>
  );
}
