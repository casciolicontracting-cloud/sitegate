'use client';

// Room list editor, used in the review step and on the Rooms tab. Rooms read from the floor
// plans, designer sheets or a setup file are suggestions until saved here. Each room can carry
// the designer's specs; those become checks in the tasks where they're built or installed.

import { useState } from 'react';
import { newId } from '@/lib/supabase';
import {
  HOUSE_ROOM_ID, ROOM_KINDS, ROOM_KIND_LABEL, SPEC_CATEGORIES, SPEC_CATEGORY_LABEL, roomId,
  type Box, type Room, type RoomSpec,
} from '@/lib/template';
import type { Sheet } from '@/lib/types';
import { SheetViewer } from './ui';

/** Final room ids from name + level, so checklist progress stays attached to the room. */
export function finalizeRooms(rooms: Room[]): Room[] {
  const seen = new Set<string>();
  return rooms.filter((r) => r.name.trim()).map((r) => {
    const house = r.scope === 'house';
    const base = house ? HOUSE_ROOM_ID : roomId(r.name.trim(), r.level.trim());
    let id = base;
    for (let n = 2; seen.has(id); n++) id = `${base}-${n}`;
    seen.add(id);
    const specIds = new Set<string>();
    const specs = (r.specs || [])
      .filter((s) => s.item.trim() || s.spec.trim())
      .map((s) => {
        let sid = s.id || newId().slice(0, 8);
        while (specIds.has(sid)) sid = `${sid}-x`;
        specIds.add(sid);
        return { ...s, id: sid, item: s.item.trim(), spec: s.spec.trim(), source: s.source?.trim() || undefined };
      });
    return { ...r, id, name: house ? 'Whole house' : r.name.trim(), level: house ? '' : r.level.trim(), specs };
  });
}

export function RoomsEditor({ rooms, sheets, onChange }: { rooms: Room[]; sheets: Sheet[]; onChange: (rooms: Room[]) => void }) {
  const [view, setView] = useState<{ sheet: Sheet; box: Box } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const set = (i: number, patch: Partial<Room>) => onChange(rooms.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const hasHouse = rooms.some((r) => r.scope === 'house');

  return (
    <>
      <div className="room-list">
        {rooms.map((r, i) => {
          const sheet = sheets.find((s) => s.id === r.sheet);
          const specs = r.specs || [];
          const isOpen = open === r.id;
          const house = r.scope === 'house';
          return (
            <div className="room-edit" key={r.id}>
              <div className="room-row">
                {house ? (
                  <strong className="room-house">Whole house <span className="small muted">· specs that apply throughout</span></strong>
                ) : (
                  <>
                    <input id={`rm-name-${i}`} type="text" aria-label="Room name" placeholder="Room name" value={r.name} onChange={(e) => set(i, { name: e.target.value })} />
                    <input id={`rm-level-${i}`} type="text" aria-label="Level" placeholder="Level (e.g. Second floor)" value={r.level} onChange={(e) => set(i, { level: e.target.value })} />
                    <select id={`rm-kind-${i}`} aria-label="Room type" value={r.kind} onChange={(e) => set(i, { kind: e.target.value as Room['kind'] })}>
                      {ROOM_KINDS.map((k) => <option key={k} value={k}>{ROOM_KIND_LABEL[k]}</option>)}
                    </select>
                  </>
                )}
                <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                  <button type="button" className="btn btn-sm" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
                    Specs{specs.length ? ` (${specs.length})` : ''}
                  </button>
                  {sheet && r.box && <button type="button" className="btn btn-sm" onClick={() => setView({ sheet, box: r.box! })}>View</button>}
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange(rooms.filter((_, j) => j !== i))}>Remove</button>
                </div>
              </div>
              {isOpen && <SpecEditor specs={specs} onChange={(next) => set(i, { specs: next })} />}
            </div>
          );
        })}
      </div>
      <div className="row">
        <button type="button" className="btn btn-sm"
          onClick={() => onChange([...rooms, { id: `new-${newId()}`, name: '', level: rooms.filter((r) => r.scope !== 'house').at(-1)?.level || '', kind: 'bedroom', specs: [] }])}>Add room</button>
        {!hasHouse && (
          <button type="button" className="btn btn-sm"
            onClick={() => { onChange([{ id: HOUSE_ROOM_ID, name: 'Whole house', level: '', kind: 'other', scope: 'house', specs: [] }, ...rooms]); setOpen(HOUSE_ROOM_ID); }}>
            Add whole-house specs
          </button>
        )}
      </div>
      {view && <SheetViewer path={view.sheet.image_path} title={view.sheet.number || 'Floor plan'} focus={view.box} onClose={() => setView(null)} />}
    </>
  );
}

function SpecEditor({ specs, onChange }: { specs: RoomSpec[]; onChange: (specs: RoomSpec[]) => void }) {
  const set = (i: number, patch: Partial<RoomSpec>) => onChange(specs.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  return (
    <div className="spec-edit">
      {specs.length === 0 && <p className="small muted">No specs yet. Add each selection the designer has given for this room.</p>}
      {specs.map((s, i) => (
        <div className="spec-row" key={s.id}>
          <select id={`sp-cat-${s.id}`} aria-label="Category" value={s.category} onChange={(e) => set(i, { category: e.target.value as RoomSpec['category'] })}>
            {SPEC_CATEGORIES.map((c) => <option key={c} value={c}>{SPEC_CATEGORY_LABEL[c]}</option>)}
          </select>
          <input id={`sp-item-${s.id}`} type="text" aria-label="Item" placeholder="Item (e.g. Vanity faucet)" value={s.item} onChange={(e) => set(i, { item: e.target.value })} />
          <input id={`sp-spec-${s.id}`} type="text" aria-label="Specification" placeholder="Product, model, colour, size, finish" value={s.spec} onChange={(e) => set(i, { spec: e.target.value })} className="spec-text" />
          <input id={`sp-src-${s.id}`} type="text" aria-label="Source sheet" placeholder="Sheet (e.g. ID-204)" value={s.source || ''} onChange={(e) => set(i, { source: e.target.value })} />
          <label className="spec-pending small"><input type="checkbox" checked={!!s.pending} onChange={(e) => set(i, { pending: e.target.checked || undefined })} /> Pending</label>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange(specs.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start' }}
        onClick={() => onChange([...specs, { id: newId().slice(0, 8), category: specs.at(-1)?.category || 'flooring', item: '', spec: '' }])}>Add spec</button>
    </div>
  );
}
