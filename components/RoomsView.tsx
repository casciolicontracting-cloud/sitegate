'use client';

// Rooms tab: every room with the designer's specs and how far along it is, plus editing,
// importing a setup file, pulling specs in from the drawings, and exporting the setup.

import { useMemo, useState } from 'react';
import { collectRooms } from '@/lib/status';
import { mergeRooms, toSetupFile } from '@/lib/setupFile';
import {
  normalizeFeatures, roomLabel, sortRooms, ROOM_KIND_LABEL, SPEC_CATEGORIES, SPEC_CATEGORY_LABEL,
  type Room, type RoomSpec,
} from '@/lib/template';
import type { ProjectStore } from '@/lib/useProject';
import type { Nav } from './ProjectApp';
import { ImportSetup } from './ImportSetup';
import { finalizeRooms, RoomsEditor } from './Rooms';
import { Fold, Meter, toast, toastError } from './ui';

export function RoomsView({ store, nav }: { store: ProjectStore; nav: Nav }) {
  const { data, engine } = store;
  const [edit, setEdit] = useState<Room[] | null>(null);
  const [q, setQ] = useState('');
  const saved = useMemo(() => sortRooms(normalizeFeatures(data?.project.features).rooms), [data?.project.features]);
  if (!data || !engine) return null;

  async function save() {
    const final = finalizeRooms(edit || []);
    const baths = final.filter((r) => r.kind === 'bathroom' && r.scope !== 'house').length;
    try {
      await store.updateProject({ features: { ...data!.project.features, rooms: final, ...(baths ? { bathrooms: baths } : {}) } });
      store.log('rooms_updated', { rooms: final.length, specs: final.reduce((n, r) => n + (r.specs?.length || 0), 0) });
      toast(`Saved ${final.length} room${final.length === 1 ? '' : 's'}. Their specs are now in the checklists.`);
      setEdit(null);
    } catch (e) { toastError(e); }
  }

  function fromDrawings() {
    const found = collectRooms(data!.sheets);
    const merged = mergeRooms(saved, found);
    const added = merged.reduce((n, r) => n + (r.specs?.length || 0), 0) - saved.reduce((n, r) => n + (r.specs?.length || 0), 0);
    setEdit(merged);
    toast(found.length
      ? `Found ${merged.length - saved.length} new room${merged.length - saved.length === 1 ? '' : 's'} and ${Math.max(0, added)} new spec${added === 1 ? '' : 's'} on the drawings. Check them, then save.`
      : 'No rooms or specs have been read from the drawings yet. Use "Find rooms and views with Claude" on the Drawings tab first.');
  }

  function download() {
    const blob = new Blob([toSetupFile(data!.project, data!.sheets)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(data!.project.name || 'project').replace(/[^\w-]+/g, '-').toLowerCase()}-setup.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  if (edit) {
    return (
      <div className="stack-lg">
        <div className="section-head"><h1>Edit rooms</h1></div>
        <p className="muted small" style={{ maxWidth: '65ch' }}>
          Add each room&apos;s specs from the designer&apos;s package. Fixtures, lighting, appliances and registers become rough-in checks
          (so locations are confirmed before close-in) and finish checks; finishes become checks in flooring, tile, paint, trim, cabinetry and each bathroom.
          Renaming a room starts its checklist sections over.
        </p>
        <RoomsEditor rooms={edit} sheets={data.sheets} onChange={setEdit} />
        <div className="row sticky-actions">
          <button className="btn btn-primary" onClick={save}>Save rooms</button>
          <button className="btn btn-ghost" onClick={() => setEdit(null)}>Cancel</button>
        </div>
      </div>
    );
  }

  const needle = q.trim().toLowerCase();
  const matches = (r: Room, s?: RoomSpec) => !needle || `${roomLabel(r)} ${s ? `${s.item} ${s.spec} ${s.source || ''}` : ''}`.toLowerCase().includes(needle);
  const shown = saved.filter((r) => matches(r) || (r.specs || []).some((s) => matches(r, s)));
  const specTotal = saved.reduce((n, r) => n + (r.specs?.length || 0), 0);
  const pendingTotal = saved.reduce((n, r) => n + (r.specs || []).filter((s) => s.pending).length, 0);

  return (
    <div className="stack-lg">
      <div className="section-head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>Rooms</h1>
          <span className="muted small num">{saved.length} rooms · {specTotal} specs{pendingTotal ? ` · ${pendingTotal} selections pending` : ''}</span>
        </div>
        <div className="row">
          <button className="btn btn-primary" onClick={() => setEdit(saved)}>{saved.length ? 'Edit rooms and specs' : 'Set up rooms'}</button>
          <button className="btn" onClick={fromDrawings}>Add from drawings</button>
          <ImportSetup store={store} />
          {saved.length > 0 && <button className="btn btn-ghost" onClick={download}>Export setup file</button>}
        </div>
      </div>

      {saved.length === 0 ? (
        <div className="panel-box empty stack" style={{ alignItems: 'center' }}>
          <h2>No rooms yet</h2>
          <p style={{ maxWidth: '55ch' }}>Rooms give every checklist a section per room, and the designer&apos;s room-by-room specs become checks in the tasks where each item is roughed in and installed.</p>
        </div>
      ) : (
        <>
          <input id="room-search" type="text" placeholder="Search rooms and specs (e.g. faucet, ensuite, tile)" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="fold-list">
            {/* Rooms start closed; a search opens the rooms it finds. */}
            {shown.map((r) => <RoomCard key={`${r.id}${needle ? ':q' : ''}`} room={r} store={store} nav={nav} open={!!needle} filter={needle ? (s) => matches(r, s) || matches(r) : undefined} />)}
            {shown.length === 0 && <div className="empty">Nothing matches “{q}”.</div>}
          </div>
        </>
      )}
    </div>
  );
}

function RoomCard({ room: r, store, nav, filter, open }: { room: Room; store: ProjectStore; nav: Nav; filter?: (s: RoomSpec) => boolean; open?: boolean }) {
  const engine = store.engine!;
  const prog = engine.roomProgress(r.id);
  const specs = (r.specs || []).filter((s) => !filter || filter(s));
  const pending = (r.specs || []).filter((s) => s.pending).length;
  const byCat = SPEC_CATEGORIES.map((c) => [c, specs.filter((s) => s.category === c)] as const).filter(([, list]) => list.length);
  return (
    <Fold className="room-fold" open={open}
      title={<><span className="t">{r.scope === 'house' ? 'Whole house' : r.name}</span><span className="s">{r.scope === 'house' ? 'Applies throughout' : [r.level, ROOM_KIND_LABEL[r.kind]].filter(Boolean).join(' · ')}</span></>}
      meta={<>{pending > 0 && <span className="pill warn">{pending} pending</span>}{prog.total > 0 && <span className="small muted num">{prog.done}/{prog.total}</span>}</>}>
      {prog.total > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          <Meter pct={prog.pct} />
          <span className="small muted num">{prog.done} of {prog.total} checks done</span>
        </div>
      )}
      {r.notes && <p className="small">{r.notes}</p>}
      {byCat.length === 0 ? <p className="small muted">No designer specs for this room yet.</p> : (
        <div className="spec-table">
          {byCat.map(([c, list]) => (
            <div key={c} className="spec-cat">
              <span className="label">{SPEC_CATEGORY_LABEL[c]}</span>
              {list.map((s) => (
                <div key={s.id} className="spec-line">
                  <span className="spec-item">{s.item || '—'}</span>
                  <span className="spec-val">
                    {s.pending && <span className="pill warn" style={{ marginRight: 6 }}>Pending</span>}
                    {s.spec}{s.source && <span className="mono muted small"> · {s.source}</span>}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      {prog.tasks.length > 0 && (
        <details className="small">
          <summary>In {prog.tasks.length} task{prog.tasks.length === 1 ? '' : 's'}</summary>
          <div className="row" style={{ marginTop: 6, gap: 6 }}>
            {prog.tasks.map(({ task, done, total }) => (
              <button key={task.key} className="btn btn-sm" onClick={() => nav.openTask(task.key)}>{task.name} <span className="muted num">{done}/{total}</span></button>
            ))}
          </div>
        </details>
      )}
    </Fold>
  );
}
