'use client';

// "Import setup file": loads rooms with designer specs, house features, the sheet register and
// designer questions from one SiteGate setup file. Shows exactly what will change before saving.

import { useState } from 'react';
import { parseSetup, planImport, questionSheet, type ImportPlan, type ParsedSetup } from '@/lib/setupFile';
import type { ProjectStore } from '@/lib/useProject';
import type { Project } from '@/lib/types';
import { toast, toastError } from './ui';

export function ImportSetup({ store, onDone, label = 'Import setup file' }: { store: ProjectStore; onDone?: () => void; label?: string }) {
  const [parsed, setParsed] = useState<ParsedSetup | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const data = store.data;
  if (!data) return null;

  async function read(file: File) {
    try {
      const p = parseSetup(await file.text());
      const existingQs = data!.notes.filter((n) => n.kind === 'question').map((n) => n.body);
      setParsed(p);
      setPlan(planImport(p, data!.project, data!.sheets, existingQs));
    } catch (e) { toastError(e); }
  }

  async function apply() {
    if (!plan || !parsed) return;
    setBusy(true);
    try {
      // Project details from the file fill in blanks only; what's already typed in stays.
      const cur = data!.project;
      const details = Object.fromEntries(Object.entries(plan.projectPatch).filter(([k]) => !cur[k as keyof Project])) as Partial<Project>;
      await store.updateProject({ ...details, features: plan.features });
      for (const u of plan.sheetUpdates) await store.upsertSheet({ ...u.sheet, ...u.patch });
      // Sheet numbers may have just been filled in above, so match pins against the updated sheets.
      const sheetsNow = data!.sheets.map((s) => ({ ...s, ...plan.sheetUpdates.find((u) => u.sheet.id === s.id)?.patch }));
      for (const q of plan.newQuestions) {
        const sh = questionSheet(q, sheetsNow);
        await store.addNote({ kind: 'question', body: q.source ? `${q.text} (${q.source})` : q.text, task_key: 'pre-drawings', phase_key: 'pre', trade: q.to, answer: null,
          ...(sh && q.at ? { sheet_id: sh.id, pin_x: q.at[0], pin_y: q.at[1], pin_rev: sh.revision || null } : {}) });
      }
      store.log('setup_imported', { rooms: parsed.rooms.length, specs: plan.specCount, sheets: plan.sheetUpdates.length, questions: plan.newQuestions.length });
      toast(`Imported ${parsed.rooms.length} room${parsed.rooms.length === 1 ? '' : 's'} and ${plan.specCount} spec${plan.specCount === 1 ? '' : 's'}.`);
      setParsed(null); setPlan(null);
      onDone?.();
    } catch (e) { toastError(e); } finally { setBusy(false); }
  }

  if (!plan || !parsed) {
    return (
      <label className="btn">
        {label}
        <input id="setup-file" type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ''; }} />
      </label>
    );
  }

  const filled = Object.keys(parsed.features).length;
  const details = Object.entries(plan.projectPatch).filter(([k]) => !data.project[k as keyof typeof data.project]);
  return (
    <div className="panel-box stack import-preview">
      <h3>Import setup file</h3>
      <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
        <li><strong>{parsed.rooms.length}</strong> room{parsed.rooms.length === 1 ? '' : 's'} with <strong>{plan.specCount}</strong> spec{plan.specCount === 1 ? '' : 's'}: {plan.newRooms} new, {plan.updatedRooms} matched to rooms already here (their specs are combined, ticked checks stay ticked)</li>
        {filled > 0 && <li>{filled} house feature{filled === 1 ? '' : 's'} set from the file</li>}
        {details.length > 0 && <li>Project details filled in: {details.map(([k]) => k.replace('_', ' ')).join(', ')}</li>}
        {parsed.sheets.length > 0 && <li>{plan.sheetUpdates.length} of {parsed.sheets.length} sheets matched and updated (number, title, revision, topics){plan.unmatchedSheets.length ? `. Not matched: ${plan.unmatchedSheets.slice(0, 6).map((s) => s.number || s.file).join(', ')}${plan.unmatchedSheets.length > 6 ? '…' : ''}. Upload those drawings first, then import again.` : ''}</li>}
        {parsed.questions.length > 0 && <li>{plan.newQuestions.length} new question{plan.newQuestions.length === 1 ? '' : 's'} for the designer{parsed.questions.length > plan.newQuestions.length ? ` (${parsed.questions.length - plan.newQuestions.length} already on the project)` : ''}</li>}
        {parsed.warnings.map((w) => <li key={w} className="muted">{w}</li>)}
      </ul>
      <details className="small">
        <summary>Rooms in this file</summary>
        <ul style={{ paddingLeft: 18, margin: '6px 0 0' }}>
          {parsed.rooms.map((r) => <li key={r.id}>{r.scope === 'house' ? 'Whole house' : `${r.name}${r.level ? ` · ${r.level}` : ''}`} <span className="muted num">({r.specs?.length || 0} specs)</span></li>)}
        </ul>
      </details>
      <div className="row">
        <button className="btn btn-primary" disabled={busy} onClick={apply}>{busy ? 'Importing…' : 'Import'}</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => { setParsed(null); setPlan(null); }}>Cancel</button>
      </div>
    </div>
  );
}
