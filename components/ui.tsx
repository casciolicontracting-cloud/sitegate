'use client';

import { useEffect, useRef, useState } from 'react';
import { DOC_ACCEPT, fileUrl, removeFiles, uploadDocs } from '@/lib/supabase';
import type { Box } from '@/lib/template';
import type { GateStatus, TaskStatus } from '@/lib/status';
import { GATE_LABEL, INSP_LABEL, TASK_LABEL } from '@/lib/status';
import type { FileRef, InspStatus } from '@/lib/types';

// ---- toast -------------------------------------------------------------
type ToastMsg = { text: string; bad?: boolean; id: number };
let push: ((m: ToastMsg) => void) | null = null;
export function toast(text: string, bad = false) {
  push?.({ text, bad, id: Date.now() });
}
export function toastError(e: unknown) {
  toast(e instanceof Error ? e.message : String(e), true);
}
export function Toaster() {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  useEffect(() => {
    push = (m) => setMsg(m);
    return () => { push = null; };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), msg.bad ? 6000 : 2800);
    return () => clearTimeout(t);
  }, [msg]);
  if (!msg) return null;
  return <div role="status" className={`toast ${msg.bad ? 'bad' : ''}`}>{msg.text}</div>;
}

// ---- brand -------------------------------------------------------------
export function Mark() {
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true">
      <path d="M256 92 L404 240 L256 388 L108 240 Z" fill="none" stroke="var(--accent)" strokeWidth="40" strokeLinejoin="round" />
      <path d="M188 244 L236 292 L326 196" fill="none" stroke="currentColor" strokeWidth="40" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** "SITEGATE / CONSTRUCTION" wordmark, set like a hotel logotype. */
export function Wordmark({ small }: { small?: boolean }) {
  return (
    <span className={`wordmark${small ? ' sm' : ''}`}>
      <span className="wm-name">SiteGate</span>
      <span className="wm-sub">Construction</span>
    </span>
  );
}

// ---- pills -------------------------------------------------------------
const TASK_TONE: Record<TaskStatus, string> = { ready: 'go', active: 'go', review: 'warn', verified: 'ok' };
const GATE_TONE: Record<GateStatus, string> = { open: 'go', ready: 'warn', passed: 'ok' };
const INSP_TONE: Record<InspStatus, string> = { pending: 'lock', requested: 'go', scheduled: 'blue', passed: 'ok', failed: 'bad', na: 'lock' };

export const TaskPill = ({ s }: { s: TaskStatus }) => <span className={`pill ${TASK_TONE[s]}`}>{TASK_LABEL[s]}</span>;
export const GatePill = ({ s }: { s: GateStatus }) => <span className={`pill ${GATE_TONE[s]}`}>{GATE_LABEL[s]}</span>;
export const InspPill = ({ s }: { s: InspStatus }) => <span className={`pill ${INSP_TONE[s]}`}>{INSP_LABEL[s]}</span>;

export function Meter({ pct }: { pct: number }) {
  return <div className="meter" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>;
}

// ---- private images -----------------------------------------------------
export function useFileUrl(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setUrl(null);
    fileUrl(path).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [path]);
  return url;
}

export function StoredImage({ path, alt, className }: { path: string | null | undefined; alt: string; className?: string }) {
  const url = useFileUrl(path);
  if (!url) return <span className="muted small">{path ? 'Loading…' : 'No image'}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={className} loading="lazy" />;
}

/** Widen a box a little so a crop shows its surroundings, and keep it on the sheet. */
function padBox([x0, y0, x1, y1]: Box, pad = 0.02): Box {
  return [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(1, x1 + pad), Math.min(1, y1 + pad)];
}

/**
 * A cropped view of part of a stored sheet image. The full image is positioned inside
 * a clipped frame, so no canvas work (or extra upload) is needed.
 */
export function DrawingCrop({ path, box, label, onOpen }: { path: string | null; box: Box; label: string; onOpen: () => void }) {
  const url = useFileUrl(path);
  const [ratio, setRatio] = useState<number | null>(null); // sheet width / height
  const [x0, y0, x1, y1] = padBox(box);
  const w = x1 - x0, h = y1 - y0;
  return (
    <button type="button" className="crop" onClick={onOpen} aria-label={`Open drawing: ${label}`}>
      <span className="crop-frame" style={{ aspectRatio: ratio ? `${w * ratio} / ${h}` : '4 / 3' }}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" loading="lazy" onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
            style={{ width: `${100 / w}%`, height: `${100 / h}%`, left: `${(-x0 / w) * 100}%`, top: `${(-y0 / h) * 100}%` }} />
        ) : <span className="muted small" style={{ padding: 8 }}>Loading…</span>}
      </span>
      <span className="crop-label small">{label}</span>
    </button>
  );
}

export function SheetViewer({ path, title, focus, onClose, actions }: { path: string | null; title: string; focus?: Box; onClose: () => void; actions?: React.ReactNode }) {
  const url = useFileUrl(path);
  const fb = focus ? padBox(focus) : null;
  const [zoom, setZoom] = useState(fb ? Math.min(6, Math.max(1, 0.9 / Math.max(fb[2] - fb[0], fb[3] - fb[1]))) : 1);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  // Open scrolled to the focus area.
  const onImg = (img: HTMLImageElement) => {
    const el = scroller.current;
    if (!el || !fb) return;
    el.scrollLeft = fb[0] * img.clientWidth - 12;
    el.scrollTop = fb[1] * img.clientHeight - 12;
  };
  return (
    <div className="viewer" role="dialog" aria-label={title}>
      <div className="viewer-bar">
        <strong className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</strong>
        <button className="btn btn-sm" onClick={() => setZoom((z) => Math.max(1, z / 1.5))} aria-label="Zoom out">−</button>
        <span className="num small">{Math.round(zoom * 100)}%</span>
        <button className="btn btn-sm" onClick={() => setZoom((z) => Math.min(6, z * 1.5))} aria-label="Zoom in">+</button>
        {actions}
        <button className="btn btn-sm" onClick={onClose}>Close</button>
      </div>
      <div className="viewer-img" ref={scroller}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt={title} style={{ width: `${zoom * 100}%` }} onLoad={(e) => onImg(e.currentTarget)} /> : <p className="muted" style={{ padding: 20 }}>Loading sheet…</p>}
      </div>
    </div>
  );
}

export function fmtDate(s: string | null | undefined) {
  if (!s) return '';
  const d = new Date(s.length === 10 ? s + 'T12:00:00' : s);
  return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---- site photos --------------------------------------------------------

/** "Take photo" opens the camera; "From gallery" picks one or more saved photos. */
export function PhotoButtons({ busy, onFiles, small }: { busy: boolean; onFiles: (files: File[]) => void; small?: boolean }) {
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (files.length) onFiles(files);
  };
  const cls = `btn${small ? ' btn-sm' : ''}`;
  return (
    <div className="row" style={{ gap: 8 }}>
      <label className={cls} aria-disabled={busy}>
        Take photo
        <input type="file" accept="image/*" capture="environment" hidden disabled={busy} onChange={pick} />
      </label>
      <label className={cls} aria-disabled={busy}>
        From gallery
        <input type="file" accept="image/*" multiple hidden disabled={busy} onChange={pick} />
      </label>
    </div>
  );
}

/** Uploaded photos with full-screen view, delete, and add from camera or gallery. */
export function PhotoGrid({ paths, onAdd, onDelete, title = 'Photo', small }: {
  paths: string[]; onAdd: (files: File[]) => Promise<void>; onDelete: (path: string) => Promise<void>; title?: string; small?: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<string | null>(null);
  async function add(files: File[]) {
    setBusy(`Uploading ${files.length} photo${files.length === 1 ? '' : 's'}…`);
    try { await onAdd(files); toast(files.length === 1 ? 'Photo added.' : `${files.length} photos added.`); } catch (e) { toastError(e); } finally { setBusy(null); }
  }
  async function del(path: string) {
    if (!window.confirm('Delete this photo? This can\'t be undone.')) return;
    setBusy('Deleting…');
    try { await onDelete(path); setView(null); toast('Photo deleted.'); } catch (e) { toastError(e); } finally { setBusy(null); }
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      {paths.length > 0 && (
        <div className={`photos${small ? ' photos-sm' : ''}`}>
          {paths.map((p) => (
            <span key={p} className="ph">
              <button type="button" className="ph-open" onClick={() => setView(p)} aria-label={`Open ${title.toLowerCase()}`}><StoredImage path={p} alt={title} /></button>
              <button type="button" className="ph-del" onClick={() => del(p)} disabled={!!busy} aria-label="Delete photo">×</button>
            </span>
          ))}
        </div>
      )}
      {busy ? <span className="small muted">{busy}</span> : <PhotoButtons busy={false} onFiles={add} small={small} />}
      {view && (
        <SheetViewer path={view} title={title} onClose={() => setView(null)}
          actions={<button className="btn btn-sm btn-danger" onClick={() => del(view)}>Delete</button>} />
      )}
    </div>
  );
}

/** Photos picked before the record they belong to exists (a new deficiency). */
export function StagedPhotos({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const u = files.map((f) => URL.createObjectURL(f));
    setUrls(u);
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, [files]);
  return (
    <div className="stack" style={{ gap: 8 }}>
      {files.length > 0 && (
        <div className="photos photos-sm">
          {urls.map((u, i) => (
            <span key={u} className="ph">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="Photo to upload" />
              <button type="button" className="ph-del" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label="Remove photo">×</button>
            </span>
          ))}
        </div>
      )}
      <PhotoButtons busy={false} small onFiles={(f) => onChange([...files, ...f])} />
    </div>
  );
}

// ---- documents ------------------------------------------------------------

/** Open a stored file in a new tab (opened first so phones don't block the pop-up). */
export async function openStored(path: string) {
  const w = window.open('', '_blank');
  const u = await fileUrl(path);
  if (!u) { w?.close(); toast('Couldn’t open that file.', true); return; }
  if (w) w.location.href = u; else window.location.href = u;
}

const fmtSize = (n?: number) => (!n ? '' : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const fileKind = (f: FileRef) => (f.name.split('.').pop() || 'file').toUpperCase().slice(0, 4);

/**
 * Attached documents (quotes, reports, receipts, photos): open, remove, and attach more.
 * Uploads go to `folder`; the caller saves the new list.
 */
export function FileList({ files, folder, onChange, label = 'Attach file', empty }: {
  files: FileRef[]; folder: string; onChange: (files: FileRef[]) => Promise<void>; label?: string; empty?: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  async function add(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = [...(e.target.files || [])];
    e.target.value = '';
    if (!picked.length) return;
    setBusy(`Uploading ${picked.length} file${picked.length === 1 ? '' : 's'}…`);
    try { await onChange([...files, ...(await uploadDocs(folder, picked))]); toast('Attached.'); } catch (err) { toastError(err); } finally { setBusy(null); }
  }
  async function del(f: FileRef) {
    if (!window.confirm(`Remove ${f.name}? This deletes the file.`)) return;
    setBusy('Removing…');
    try { await onChange(files.filter((x) => x.path !== f.path)); await removeFiles([f.path]); } catch (err) { toastError(err); } finally { setBusy(null); }
  }
  return (
    <div className="files">
      {files.length === 0 && empty && <span className="small muted">{empty}</span>}
      {files.map((f) => (
        <span key={f.path} className="file-chip">
          <button type="button" className="file-open" onClick={() => openStored(f.path)} title={f.name}>
            <span className="file-kind">{fileKind(f)}</span>
            <span className="file-name">{f.name}</span>
            {f.size ? <span className="file-size">{fmtSize(f.size)}</span> : null}
          </button>
          <button type="button" className="file-del" onClick={() => del(f)} disabled={!!busy} aria-label={`Remove ${f.name}`}>×</button>
        </span>
      ))}
      {busy ? <span className="small muted">{busy}</span> : (
        <label className="btn btn-sm btn-quiet">
          + {label}
          <input type="file" accept={DOC_ACCEPT} multiple hidden onChange={add} />
        </label>
      )}
    </div>
  );
}

/** A section that folds closed: summary line always visible, body on tap. */
export function Fold({ title, meta, open, children, className }: {
  title: React.ReactNode; meta?: React.ReactNode; open?: boolean; children: React.ReactNode; className?: string;
}) {
  return (
    <details className={`fold${className ? ` ${className}` : ''}`} open={open}>
      <summary><span className="fold-title">{title}</span>{meta != null && <span className="fold-meta">{meta}</span>}<span className="fold-caret" aria-hidden="true" /></summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}

/** Dollar amounts: "$12,450". */
export const money = (n: number | null | undefined) =>
  n == null || Number.isNaN(n) ? '—' : n.toLocaleString('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
