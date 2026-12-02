'use client';

// Demo tab: utility disconnects, water meter return, sanitary line scope, and the
// demolition / utility / municipal contacts (from the shared contacts table).
// Saved on projects.demo (migration 0008).

import { useState } from 'react';
import {
  DEMO_LABEL, DEMO_ROLES, DEMO_STATUS, DEMO_TONE, demoProgress, disconnectHint, METER_STATUS, normalizeDemo, SEWER_CONDITION,
} from '@/lib/clientDemo';
import { newId } from '@/lib/supabase';
import type { ProjectStore } from '@/lib/useProject';
import type { Contact, DemoInfo, Disconnect, MeterReturn, SewerScope } from '@/lib/types';
import type { Nav } from './ProjectApp';
import { FileList, Fold, fmtDate, toast, toastError, today } from './ui';

export function DemoView({ store, nav }: { store: ProjectStore; nav: Nav }) {
  const { data } = store;
  const [newService, setNewService] = useState('');
  if (!data) return null;
  const d = normalizeDemo(data.project.demo);
  const prog = demoProgress(d);
  const pid = data.project.id;
  const save = (next: Partial<DemoInfo>) => store.updateProject({ demo: { ...d, ...next } });
  const saveDisc = (id: string, patch: Partial<Disconnect>) =>
    save({ disconnects: d.disconnects.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const condition = SEWER_CONDITION.find(([k]) => k === (d.sewer.condition || 'unknown'))?.[1];

  return (
    <div className="stack-lg">
      <header className="page-head">
        <button className="btn-link" style={{ alignSelf: 'flex-start' }} onClick={() => nav.go('flow')}>← Construction plan</button>
        <span className="label">Runs alongside pre-construction &amp; permits</span>
        <h1>Demo</h1>
      </header>

      <div className="stats">
        <div className={`stat${prog.allClear ? ' good' : ''}`}><span className="label">Disconnects</span><b className="num">{prog.done}/{prog.total}</b><span className="small muted">{prog.allClear ? 'All clear for demo' : 'services confirmed off'}</span></div>
        <div className="stat"><span className="label">Water meter</span><b className="stat-word">{METER_STATUS.find(([k]) => k === d.meter.status)?.[1]}</b><span className="small muted">{d.meter.returned_on ? `Returned ${fmtDate(d.meter.returned_on)}` : 'Return to the city'}</span></div>
        <div className="stat"><span className="label">Sanitary scope</span><b className="stat-word">{condition}</b><span className="small muted">{d.sewer.scoped_on ? `Scoped ${fmtDate(d.sewer.scoped_on)}` : 'Camera the lateral'}</span></div>
      </div>

      <section className="stack">
        <div className="section-head"><h2>Disconnects</h2><span className="small muted">Confirm each in writing before demo starts</span></div>
        <div className="fold-list">
          {d.disconnects.map((x) => (
            <Fold key={x.id}
              title={<><span className="t">{x.service}</span><span className="s">{x.provider || disconnectHint(x.id) || 'Provider not set'}</span></>}
              meta={<><span className={`pill ${DEMO_TONE[x.status]}`}>{DEMO_LABEL[x.status]}</span>{x.done_on && <span className="small muted">{fmtDate(x.done_on)}</span>}{x.files.length > 0 && <span className="file-count" title="Attached files">{x.files.length}</span>}</>}>
              <DisconnectForm pid={pid} x={x} onSave={(p) => saveDisc(x.id, p)}
                onRemove={disconnectHint(x.id) ? undefined : () => save({ disconnects: d.disconnects.filter((y) => y.id !== x.id) })} />
            </Fold>
          ))}
        </div>
        <form className="row" onSubmit={(e) => {
          e.preventDefault();
          if (!newService.trim()) return;
          save({ disconnects: [...d.disconnects, { id: newId(), service: newService.trim(), status: 'todo', files: [] }] }).catch(toastError);
          setNewService('');
        }}>
          <input id="demo-new-service" type="text" style={{ flex: 1, minWidth: 180 }} value={newService} onChange={(e) => setNewService(e.target.value)} placeholder="Another service (well, propane tank, alarm monitoring…)" />
          <button className="btn btn-sm">Add</button>
        </form>
      </section>

      <section className="stack">
        <h2>Water meter return</h2>
        <MeterForm pid={pid} m={d.meter} onSave={(meter) => save({ meter })} />
      </section>

      <section className="stack">
        <h2>Sanitary line scope</h2>
        <SewerForm pid={pid} s={d.sewer} onSave={(sewer) => save({ sewer })} />
      </section>

      <DemoContacts store={store} nav={nav} />
    </div>
  );
}

function StatusToggles<K extends string>({ options, value, onPick }: { options: Array<[K, string]>; value: K; onPick: (k: K) => void }) {
  return <div className="toggles">{options.map(([k, label]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)}>{label}</button>)}</div>;
}

function DisconnectForm({ pid, x, onSave, onRemove }: { pid: string; x: Disconnect; onSave: (p: Partial<Disconnect>) => Promise<void>; onRemove?: () => Promise<void> }) {
  const [f, setF] = useState({ provider: x.provider || '', reference: x.reference || '', requested_on: x.requested_on || '', done_on: x.done_on || '', notes: x.notes || '' });
  const dirty = f.provider !== (x.provider || '') || f.reference !== (x.reference || '') || f.requested_on !== (x.requested_on || '') || f.done_on !== (x.done_on || '') || f.notes !== (x.notes || '');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  function pick(status: Disconnect['status']) {
    const p: Partial<Disconnect> = { status };
    if (status === 'requested' && !x.requested_on) p.requested_on = today();
    if (status === 'done' && !x.done_on) p.done_on = today();
    onSave(p).then(() => setF((v) => ({ ...v, requested_on: p.requested_on || v.requested_on, done_on: p.done_on || v.done_on }))).catch(toastError);
  }
  return (
    <div className="stack">
      <StatusToggles options={DEMO_STATUS} value={x.status} onPick={pick} />
      <div className="form-grid">
        <label className="field"><span>Provider</span><input id={`dc-prov-${x.id}`} type="text" value={f.provider} onChange={set('provider')} placeholder={disconnectHint(x.id)} /></label>
        <label className="field"><span>Work order / ticket no.</span><input id={`dc-ref-${x.id}`} type="text" value={f.reference} onChange={set('reference')} /></label>
        <label className="field"><span>Requested</span><input id={`dc-req-${x.id}`} type="date" value={f.requested_on} onChange={set('requested_on')} /></label>
        <label className="field"><span>Disconnected</span><input id={`dc-done-${x.id}`} type="date" value={f.done_on} onChange={set('done_on')} /></label>
      </div>
      <label className="field"><span>Notes</span><textarea id={`dc-notes-${x.id}`} value={f.notes} onChange={set('notes')} placeholder="Where it was capped, who confirmed, anything left live…" /></label>
      <div className="field"><span>Confirmation letters and photos</span>
        <FileList files={x.files} folder={`${pid}/demo/disconnects/${x.id}`} onChange={(files) => onSave({ files })} label="Attach" />
      </div>
      <div className="row">
        {dirty && <button className="btn btn-primary btn-sm" onClick={() => onSave({ ...f, requested_on: f.requested_on || null, done_on: f.done_on || null }).then(() => toast('Saved.')).catch(toastError)}>Save</button>}
        {onRemove && <button className="btn btn-ghost btn-sm btn-danger-text" style={{ marginLeft: 'auto' }} onClick={() => onRemove().catch(toastError)}>Remove service</button>}
      </div>
    </div>
  );
}

function MeterForm({ pid, m, onSave }: { pid: string; m: MeterReturn; onSave: (m: MeterReturn) => Promise<void> }) {
  const init = { serial: m.serial || '', final_reading: m.final_reading || '', removed_on: m.removed_on || '', returned_on: m.returned_on || '', returned_to: m.returned_to || '', receipt: m.receipt || '', notes: m.notes || '' };
  const [f, setF] = useState(init);
  const dirty = (Object.keys(init) as Array<keyof typeof init>).some((k) => f[k] !== init[k]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  function pick(status: MeterReturn['status']) {
    const p = { ...m, status };
    if (status === 'removed' && !m.removed_on) p.removed_on = today();
    if (status === 'returned' && !m.returned_on) p.returned_on = today();
    onSave(p).then(() => setF((v) => ({ ...v, removed_on: p.removed_on || v.removed_on, returned_on: p.returned_on || v.returned_on }))).catch(toastError);
  }
  return (
    <div className="panel-box stack">
      <StatusToggles options={METER_STATUS} value={m.status} onPick={pick} />
      <div className="form-grid">
        <label className="field"><span>Meter serial no.</span><input id="wm-serial" type="text" value={f.serial} onChange={set('serial')} /></label>
        <label className="field"><span>Final reading</span><input id="wm-reading" type="text" inputMode="decimal" value={f.final_reading} onChange={set('final_reading')} /></label>
        <label className="field"><span>Removed</span><input id="wm-removed" type="date" value={f.removed_on} onChange={set('removed_on')} /></label>
        <label className="field"><span>Returned</span><input id="wm-returned" type="date" value={f.returned_on} onChange={set('returned_on')} /></label>
        <label className="field"><span>Returned to</span><input id="wm-to" type="text" value={f.returned_to} onChange={set('returned_to')} placeholder="e.g. City of Hamilton, Hamilton Water" /></label>
        <label className="field"><span>Receipt / reference no.</span><input id="wm-receipt" type="text" value={f.receipt} onChange={set('receipt')} /></label>
      </div>
      <label className="field"><span>Notes</span><textarea id="wm-notes" value={f.notes} onChange={set('notes')} placeholder="Final bill, deposit, who took it…" /></label>
      <div className="field"><span>Receipt and photos</span>
        <FileList files={m.files} folder={`${pid}/demo/meter`} onChange={(files) => onSave({ ...m, files })} label="Attach" />
      </div>
      {dirty && <div className="row"><button className="btn btn-primary btn-sm" onClick={() => onSave({ ...m, ...f, removed_on: f.removed_on || null, returned_on: f.returned_on || null }).then(() => toast('Saved.')).catch(toastError)}>Save</button></div>}
    </div>
  );
}

function SewerForm({ pid, s, onSave }: { pid: string; s: SewerScope; onSave: (s: SewerScope) => Promise<void> }) {
  const init = { scoped_on: s.scoped_on || '', company: s.company || '', material: s.material || '', length: s.length || '', findings: s.findings || '', video_url: s.video_url || '' };
  const [f, setF] = useState(init);
  const dirty = (Object.keys(init) as Array<keyof typeof init>).some((k) => f[k] !== init[k]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="panel-box stack">
      <div className="field"><span>Condition</span>
        <StatusToggles options={SEWER_CONDITION} value={s.condition || 'unknown'} onPick={(condition) => onSave({ ...s, condition }).catch(toastError)} />
      </div>
      <div className="form-grid">
        <label className="field"><span>Scoped on</span><input id="ss-date" type="date" value={f.scoped_on} onChange={set('scoped_on')} /></label>
        <label className="field"><span>Company</span><input id="ss-co" type="text" value={f.company} onChange={set('company')} /></label>
        <label className="field"><span>Pipe material</span><input id="ss-mat" type="text" value={f.material} onChange={set('material')} placeholder="Clay, cast iron, PVC, Orangeburg…" /></label>
        <label className="field"><span>Length to main</span><input id="ss-len" type="text" value={f.length} onChange={set('length')} placeholder="e.g. 18 m" /></label>
      </div>
      <label className="field"><span>Findings / scope of work</span><textarea id="ss-find" value={f.findings} onChange={set('findings')} placeholder="Roots, offsets, sags, cracks; re-use, line, or replace to property line…" /></label>
      <label className="field"><span>Video link</span><input id="ss-video" type="text" inputMode="url" value={f.video_url} onChange={set('video_url')} placeholder="Link from the camera company (videos are too large to upload)" /></label>
      {s.video_url && <a className="small" href={s.video_url} target="_blank" rel="noreferrer">Open scope video</a>}
      <div className="field"><span>Report and photos</span>
        <FileList files={s.files} folder={`${pid}/demo/sewer`} onChange={(files) => onSave({ ...s, files })} label="Attach report" />
      </div>
      {dirty && <div className="row"><button className="btn btn-primary btn-sm" onClick={() => onSave({ ...s, ...f, scoped_on: f.scoped_on || null }).then(() => toast('Saved.')).catch(toastError)}>Save</button></div>}
    </div>
  );
}

function DemoContacts({ store, nav }: { store: ProjectStore; nav: Nav }) {
  const { data } = store;
  const blank: Partial<Contact> = { trade: DEMO_ROLES[0], company: '', person: '', phone: '', email: '', notes: '' };
  const [form, setForm] = useState<Partial<Contact> | null>(null);
  if (!data) return null;
  const list = data.contacts.filter((c) => DEMO_ROLES.includes(c.trade))
    .sort((a, b) => DEMO_ROLES.indexOf(a.trade) - DEMO_ROLES.indexOf(b.trade));
  const missing = DEMO_ROLES.slice(0, 6).filter((r) => !list.some((c) => c.trade === r));
  const set = (k: keyof Contact) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <section className="stack">
      <div className="section-head">
        <h2>Trades &amp; municipal contacts</h2>
        {!form && <button className="btn btn-sm" onClick={() => setForm(blank)}>+ Add contact</button>}
      </div>
      {form && (
        <form className="panel-box stack" onSubmit={(e) => { e.preventDefault(); if (!form.company && !form.person) return toast('Add a company or person.', true); store.saveContact(form).then(() => setForm(null)).catch(toastError); }}>
          <div className="form-grid">
            <label className="field"><span>Role</span><select id="dct-role" value={form.trade} onChange={set('trade')}>{DEMO_ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
            <label className="field"><span>Company / department</span><input id="dct-co" type="text" value={form.company || ''} onChange={set('company')} /></label>
            <label className="field"><span>Contact person</span><input id="dct-person" type="text" value={form.person || ''} onChange={set('person')} /></label>
            <label className="field"><span>Phone</span><input id="dct-phone" type="tel" value={form.phone || ''} onChange={set('phone')} /></label>
            <label className="field"><span>Email</span><input id="dct-email" type="email" value={form.email || ''} onChange={set('email')} /></label>
            <label className="field"><span>Account / permit no.</span><input id="dct-notes" type="text" value={form.notes || ''} onChange={set('notes')} /></label>
          </div>
          <div className="row"><button className="btn btn-primary">{form.id ? 'Save' : 'Add contact'}</button><button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
      <div className="list">
        {list.length === 0 && <div className="empty">No demo contacts yet.</div>}
        {list.map((c) => (
          <div key={c.id} className="item" style={{ cursor: 'default' }}>
            <div className="grow">
              <div className="t">{c.company || c.person}</div>
              <div className="s">{c.trade}{c.person && c.company ? ` · ${c.person}` : ''}{c.notes ? ` · ${c.notes}` : ''}</div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              {c.phone && <a className="btn btn-sm btn-quiet" href={`tel:${c.phone}`}>Call</a>}
              {c.email && <a className="btn btn-sm btn-quiet" href={`mailto:${c.email}`}>Email</a>}
              <button className="btn btn-sm btn-ghost" onClick={() => setForm(c)}>Edit</button>
            </div>
          </div>
        ))}
      </div>
      {missing.length > 0 && <p className="small muted">Still to add: {missing.join(', ')}. These also show on the <button className="btn-link" onClick={() => nav.go('contacts')}>Contacts</button> tab.</p>}
    </section>
  );
}
