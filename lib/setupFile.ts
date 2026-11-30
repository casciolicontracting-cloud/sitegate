// SiteGate setup file: one JSON file that sets up a project from the drawings and the
// designer's package. Made by hand, by Claude outside the app, or exported from a project.
// Pure functions only, so the same rules can run on a server later.
//
// {
//   "format": "sitegate-setup", "version": 1,
//   "project":  { "name", "address", "municipality", "permit_no", "owner_name" },
//   "features": { "storeys", "foundation", "walls", "garage", "cladding", "roof", "heating", "gas", "hrv", "fireplace", "servicing", "bathrooms" },
//   "rooms": [ { "name", "level", "kind", "scope": "house"?, "notes",
//                "specs": [ { "category", "item", "spec", "source", "pending" } ] } ],
//   "sheets": [ { "file", "page", "number", "title", "discipline", "revision", "topics" } ],
//   "questions": [ { "text", "source", "to", "sheet"?, "at"? } ]
//   ("sheet" is a sheet number and "at" an [x, y] spot on it as fractions from the top-left;
//    together they pin the question to that spot on the drawing.)
// }

import {
  HOUSE_ROOM_ID, ROOM_KINDS, SPEC_CATEGORIES, TOPICS, normalizeFeatures, roomId,
  type Features, type Room, type RoomKind, type RoomSpec, type SpecCategory,
} from './template';
import type { Project, Sheet } from './types';

export const SETUP_FORMAT = 'sitegate-setup';

type Json = Record<string, unknown>;
const str = (v: unknown, max: number) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
const oneOf = <T extends string>(v: unknown, opts: readonly T[]) => (typeof v === 'string' && (opts as readonly string[]).includes(v) ? (v as T) : undefined);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

export const DISCIPLINES = ['Architectural', 'Structural', 'Mechanical', 'Electrical', 'Plumbing', 'Site / civil', 'Energy', 'Interior design', 'Other'];

/** A best guess at the room type from its name, for rooms that come without one. */
export function guessRoomKind(name: string): RoomKind {
  const n = name.toLowerCase();
  if (/kitchen|pantry|servery/.test(n)) return 'kitchen';
  if (/bath|ensuite|en-suite|powder|washroom|\bwc\b|lav/.test(n)) return 'bathroom';
  if (/bed|nursery|guest/.test(n)) return 'bedroom';
  if (/living|family|great|rec|media|theatre|lounge|sitting/.test(n)) return 'living';
  if (/dining|breakfast|nook/.test(n)) return 'dining';
  if (/office|den|study|library/.test(n)) return 'office';
  if (/laundry|mud/.test(n)) return 'laundry';
  if (/hall|foyer|stair|landing|entry|vestibule|corridor/.test(n)) return 'hall';
  if (/mech|furnace|utility|electrical/.test(n)) return 'mechanical';
  if (/closet|storage|cold|w\.?i\.?c|walk-in|linen/.test(n)) return 'storage';
  if (/garage/.test(n)) return 'garage';
  return 'other';
}

const isHouseName = (name: string) => /^(whole|entire)\s+house$|^all\s+(rooms|areas)$|^general$|^throughout$/i.test(name.trim());

/** Stable spec id from its content, so re-importing the same file keeps checklist progress. */
function specId(category: string, item: string, used: Set<string>): string {
  const base = slug(`${category}-${item}`).slice(0, 50) || 'spec';
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
}

export function cleanSpecs(raw: unknown, defaultSource = ''): RoomSpec[] {
  if (!Array.isArray(raw)) return [];
  const used = new Set<string>();
  return raw.slice(0, 200).flatMap((x) => {
    const o = (x && typeof x === 'object' ? x : {}) as Json;
    const item = str(o.item, 100);
    const spec = str(o.spec, 400);
    if (!item && !spec) return [];
    const category: SpecCategory = oneOf(o.category, SPEC_CATEGORIES) || 'other';
    const source = str(o.source ?? o.where, 80) || defaultSource;
    const given = str(o.id, 60);
    const id = given && !used.has(given) ? (used.add(given), given) : specId(category, item || spec, used);
    return [{ id, category, item, spec, ...(source ? { source } : {}), ...(o.pending === true ? { pending: true } : {}) }];
  });
}

export function cleanRoom(raw: unknown): Room | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Json;
  const name = str(o.name, 60);
  if (!name) return null;
  const house = o.scope === 'house' || isHouseName(name);
  const level = house ? '' : str(o.level, 40);
  const notes = str(o.notes, 600);
  return {
    id: house ? HOUSE_ROOM_ID : roomId(name, level),
    name: house ? 'Whole house' : name,
    level,
    kind: house ? 'other' : oneOf(o.kind, ROOM_KINDS) || guessRoomKind(name),
    specs: cleanSpecs(o.specs),
    ...(house ? { scope: 'house' as const } : {}),
    ...(notes ? { notes } : {}),
  };
}

function cleanFeatures(raw: unknown): Partial<Features> {
  const x = (raw && typeof raw === 'object' ? raw : {}) as Json;
  const out: Partial<Features> = {};
  const int = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : undefined);
  const set = <K extends keyof Features>(k: K, v: Features[K] | undefined) => { if (v !== undefined) out[k] = v; };
  set('storeys', int(x.storeys, 1, 4));
  set('bathrooms', int(x.bathrooms, 0, 10));
  set('foundation', oneOf(x.foundation, ['basement', 'walkout', 'crawl', 'slab'] as const));
  set('walls', oneOf(x.walls, ['poured', 'icf', 'block'] as const));
  set('garage', oneOf(x.garage, ['attached', 'detached', 'none'] as const));
  set('roof', oneOf(x.roof, ['asphalt', 'metal', 'other'] as const));
  set('heating', oneOf(x.heating, ['gas_forced', 'heat_pump', 'electric', 'boiler'] as const));
  set('fireplace', oneOf(x.fireplace, ['none', 'gas', 'wood'] as const));
  set('servicing', oneOf(x.servicing, ['municipal', 'septic_well'] as const));
  if (typeof x.gas === 'boolean') out.gas = x.gas;
  if (typeof x.hrv === 'boolean') out.hrv = x.hrv;
  if (Array.isArray(x.cladding)) out.cladding = [...new Set(x.cladding.filter((v): v is Features['cladding'][number] => ['brick', 'stone', 'stucco', 'siding'].includes(String(v))))];
  return out;
}

export interface SetupSheet { file: string; page: number | null; number: string; title: string; discipline: string; revision: string; topics: string[] }
export interface SetupQuestion { text: string; source: string; to: string; sheet?: string; at?: [number, number] }

export interface ParsedSetup {
  project: Partial<Pick<Project, 'name' | 'address' | 'municipality' | 'permit_no' | 'owner_name'>>;
  features: Partial<Features>;
  rooms: Room[];
  sheets: SetupSheet[];
  questions: SetupQuestion[];
  warnings: string[];
}

/** Read and clean a setup file. Throws a plain-language error if it isn't one. */
export function parseSetup(text: string): ParsedSetup {
  let raw: Json;
  try { raw = JSON.parse(text.replace(/^﻿/, '')); } catch { throw new Error('This file isn’t valid JSON. A setup file is a .json file made for SiteGate.'); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('This file isn’t a SiteGate setup file.');
  if (raw.format !== SETUP_FORMAT) throw new Error(`This file isn’t a SiteGate setup file (it should say "format": "${SETUP_FORMAT}").`);
  const warnings: string[] = [];

  const p = (raw.project && typeof raw.project === 'object' ? raw.project : {}) as Json;
  const project: ParsedSetup['project'] = {};
  for (const k of ['name', 'address', 'municipality', 'permit_no', 'owner_name'] as const) {
    const v = str(p[k], 160);
    if (v) project[k] = v;
  }

  // Rooms with the same name and level are combined.
  const rooms: Room[] = [];
  for (const r of Array.isArray(raw.rooms) ? raw.rooms.slice(0, 120) : []) {
    const room = cleanRoom(r);
    if (!room) { warnings.push('Skipped a room with no name.'); continue; }
    const dup = rooms.find((x) => x.id === room.id);
    if (dup) dup.specs = mergeSpecs(dup.specs || [], room.specs || []);
    else rooms.push(room);
  }

  const sheets: SetupSheet[] = (Array.isArray(raw.sheets) ? raw.sheets.slice(0, 300) : []).flatMap((x) => {
    const o = (x && typeof x === 'object' ? x : {}) as Json;
    const s: SetupSheet = {
      file: str(o.file, 200), page: typeof o.page === 'number' ? Math.round(o.page) : null,
      number: str(o.number, 40), title: str(o.title, 160), revision: str(o.revision, 40),
      discipline: oneOf(o.discipline, DISCIPLINES) || '',
      topics: Array.isArray(o.topics) ? o.topics.filter((t) => (TOPICS as readonly string[]).includes(String(t))).map(String) : [],
    };
    return s.number || s.file ? [s] : [];
  });

  const questions: SetupQuestion[] = (Array.isArray(raw.questions) ? raw.questions.slice(0, 100) : []).flatMap((x) => {
    const o = (typeof x === 'string' ? { text: x } : x && typeof x === 'object' ? x : {}) as Json;
    const text = str(o.text, 500);
    const sheet = str(o.sheet, 40);
    const at = Array.isArray(o.at) && o.at.length === 2 && o.at.every((n) => typeof n === 'number' && n >= 0 && n <= 1) ? [o.at[0], o.at[1]] as [number, number] : undefined;
    return text ? [{ text, source: str(o.source, 80), to: str(o.to, 60) || 'Designer / architect', ...(sheet && at ? { sheet, at } : {}) }] : [];
  });

  return { project, features: cleanFeatures(raw.features), rooms, sheets, questions, warnings };
}

/**
 * Combine spec lists. A spec matching an existing one (same category and item) updates its
 * text but keeps the existing id, so ticked checks stay ticked. New specs are added.
 */
export function mergeSpecs(existing: RoomSpec[], incoming: RoomSpec[]): RoomSpec[] {
  const out = existing.map((s) => ({ ...s }));
  const used = new Set(out.map((s) => s.id));
  for (const s of incoming) {
    const key = `${s.category}|${norm(s.item)}`;
    const hit = out.find((x) => `${x.category}|${norm(x.item)}` === key && (norm(x.item) || norm(x.spec) === norm(s.spec)));
    if (hit) Object.assign(hit, { spec: s.spec || hit.spec, source: s.source || hit.source, pending: s.pending || undefined });
    else {
      const id = used.has(s.id) ? specId(s.category, `${s.item}-${s.spec}`, used) : s.id;
      used.add(id);
      out.push({ ...s, id });
    }
  }
  return out;
}

/** Find the saved room an incoming room refers to: same id, else same name on the same (or an unnamed) level. */
function matchRoom(rooms: Room[], r: Room): Room | undefined {
  if (r.scope === 'house') return rooms.find((x) => x.scope === 'house');
  const sameLevel = (x: Room) => x.scope !== 'house' && (!r.level || !x.level || norm(x.level) === norm(r.level));
  const exact = rooms.find((x) => x.id === r.id) || rooms.find((x) => sameLevel(x) && norm(x.name) === norm(r.name));
  if (exact) return exact;
  // Designers and architects often name a room differently ("Primary Ensuite" vs "Ensuite").
  // Match when one name contains the other and only one room on that floor fits.
  const a = norm(r.name);
  const near = rooms.filter((x) => sameLevel(x) && a.length >= 4 && norm(x.name).length >= 4 && (norm(x.name).includes(a) || a.includes(norm(x.name))));
  return near.length === 1 ? near[0] : undefined;
}

/**
 * Merge incoming rooms (from a setup file or the drawings) into saved rooms. Saved names, levels
 * and types win; a missing plan location or type is filled in; specs are combined.
 */
export function mergeRooms(saved: Room[], incoming: Room[]): Room[] {
  const out = saved.map((r) => ({ ...r, specs: [...(r.specs || [])] }));
  for (const r of incoming) {
    const hit = matchRoom(out, r);
    if (!hit) { out.push({ ...r, specs: [...(r.specs || [])] }); continue; }
    if (!hit.box && r.box) { hit.box = r.box; hit.sheet = r.sheet; }
    if (hit.kind === 'other' && r.kind !== 'other') hit.kind = r.kind;
    if (!hit.notes && r.notes) hit.notes = r.notes;
    hit.specs = mergeSpecs(hit.specs || [], r.specs || []);
  }
  return out;
}

export interface ImportPlan {
  projectPatch: ParsedSetup['project'];
  features: Features;
  sheetUpdates: Array<{ sheet: Sheet; patch: Partial<Sheet> }>;
  unmatchedSheets: SetupSheet[];
  newRooms: number;
  updatedRooms: number;
  specCount: number;
  newQuestions: SetupQuestion[];
}

/** Work out exactly what importing will change, for the preview and then the save. */
export function planImport(parsed: ParsedSetup, project: Project, sheets: Sheet[], existingQuestions: string[]): ImportPlan {
  const base = normalizeFeatures(project.features);
  const rooms = mergeRooms(base.rooms, parsed.rooms);
  const baths = rooms.filter((r) => r.kind === 'bathroom' && r.scope !== 'house').length;
  const features: Features = { ...base, ...parsed.features, rooms, ...(baths ? { bathrooms: baths } : {}) };

  const sheetUpdates: ImportPlan['sheetUpdates'] = [];
  const unmatchedSheets: SetupSheet[] = [];
  for (const s of parsed.sheets) {
    const hit = sheets.find((x) => s.file && x.file_name === s.file && (s.page == null || x.page === s.page))
      || sheets.find((x) => s.number && x.number && norm(x.number) === norm(s.number));
    if (!hit) { unmatchedSheets.push(s); continue; }
    const patch: Partial<Sheet> = {};
    if (s.number) patch.number = s.number;
    if (s.title) patch.title = s.title;
    if (s.discipline) patch.discipline = s.discipline;
    if (s.revision) patch.revision = s.revision;
    if (s.topics.length) patch.topics = s.topics;
    if (hit.status === 'new') patch.status = 'manual';
    if (Object.keys(patch).length) sheetUpdates.push({ sheet: hit, patch });
  }

  const seen = new Set(existingQuestions.map(norm));
  return {
    projectPatch: parsed.project,
    features,
    sheetUpdates,
    unmatchedSheets,
    newRooms: parsed.rooms.filter((r) => !matchRoom(base.rooms, r)).length,
    updatedRooms: parsed.rooms.filter((r) => matchRoom(base.rooms, r)).length,
    specCount: parsed.rooms.reduce((n, r) => n + (r.specs?.length || 0), 0),
    newQuestions: parsed.questions.filter((q) => !seen.has(norm(q.text))),
  };
}

/** The sheet a setup-file question is pinned to, matched by sheet number. */
export function questionSheet(q: SetupQuestion, sheets: Sheet[]): Sheet | undefined {
  return q.sheet && q.at ? sheets.find((x) => x.number && norm(x.number) === norm(q.sheet!)) : undefined;
}

/** Export a project's setup as a file (round-trips through parseSetup). */
export function toSetupFile(project: Project, sheets: Sheet[]): string {
  const f = normalizeFeatures(project.features);
  const { rooms, ...features } = f;
  return JSON.stringify({
    format: SETUP_FORMAT, version: 1,
    project: { name: project.name, address: project.address || '', municipality: project.municipality || '', permit_no: project.permit_no || '', owner_name: project.owner_name || '' },
    features,
    rooms: rooms.map((r) => ({
      name: r.name, level: r.level, kind: r.kind, ...(r.scope ? { scope: r.scope } : {}), ...(r.notes ? { notes: r.notes } : {}),
      specs: (r.specs || []).map((s) => ({ id: s.id, category: s.category, item: s.item, spec: s.spec, ...(s.source ? { source: s.source } : {}), ...(s.pending ? { pending: true } : {}) })),
    })),
    sheets: sheets.map((s) => ({ file: s.file_name || '', page: s.page, number: s.number, title: s.title, discipline: s.discipline, revision: s.revision, topics: s.topics })),
  }, null, 2);
}
