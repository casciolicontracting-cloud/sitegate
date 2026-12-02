import type { Box, Features, RoomKind, Topic } from './template';
import type { Schedule } from './progress';

export type Stage = 'drawings' | 'review' | 'active';

export interface Project {
  id: string;
  name: string;
  address: string | null;
  municipality: string | null;
  permit_no: string | null;
  owner_name: string | null;
  stage: Stage;
  features: Partial<Features>;
  code_edition: string;
  schedule: Schedule; // planned phase dates for the Gantt chart
  client?: Partial<ClientInfo>; // Client tab (migration 0008)
  demo?: Partial<DemoInfo>; // Demo tab (migration 0008)
  created_by: string | null;
  created_at: string;
}

export interface SheetNote {
  topic: Topic | string;
  text: string;
  where?: string;
  keep?: boolean;
  box?: Box;
  code?: string; // building code clause the sheet cites for this note, if any
}

/** A room Claude found on a floor plan sheet. */
export interface SheetRoom {
  name: string;
  level: string;
  kind: RoomKind;
  box?: Box;
  scope?: 'house';
  /** Specs read from a finish schedule or designer sheet, before anyone confirms them. */
  specs?: Array<{ category: string; item: string; spec: string; where?: string }>;
}

/** A drawing view on a sheet (plan, section, detail, schedule) and the topic it covers. */
export interface SheetRegion {
  topic: Topic | string;
  label: string;
  box: Box;
}

export interface Sheet {
  id: string;
  project_id: string;
  sort: number;
  file_name: string | null;
  page: number | null;
  image_path: string | null;
  number: string;
  title: string;
  discipline: string;
  revision: string;
  topics: string[];
  notes: SheetNote[];
  questions: SheetQuestion[];
  features: Partial<Features>;
  rooms: SheetRoom[];
  regions: SheetRegion[];
  text_layer: string | null;
  status: 'new' | 'analyzing' | 'analyzed' | 'failed' | 'manual';
  analyzed_at: string | null;
  created_at: string;
}

export interface TaskState {
  project_id: string;
  task_key: string;
  checks: Record<string, boolean>;
  photos: string[];
  assignee_contact: string | null;
  started_at: string | null;
  verified_by: string | null;
  verified_at: string | null;
  sheet_revs: Record<string, string>;
  updated_at?: string;
}

export type InspStatus = 'pending' | 'requested' | 'scheduled' | 'passed' | 'failed' | 'na';

export interface Inspection {
  project_id: string;
  insp_key: string;
  status: InspStatus;
  requested_on: string | null;
  scheduled_on: string | null;
  inspector: string | null;
  notes: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface Contact {
  id: string;
  project_id: string;
  trade: string;
  company: string | null;
  person: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
}

export interface Note {
  id: string;
  project_id: string;
  task_key: string | null;
  phase_key: string | null;
  trade: string | null;
  kind: 'note' | 'question';
  body: string;
  answer: string | null;
  answered_by?: string | null;
  answered_at?: string | null;
  created_by: string | null;
  created_at: string;
  // Pinned to a spot on a sheet (migration 0007); null when not on a drawing.
  sheet_id?: string | null;
  pin_x?: number | null;
  pin_y?: number | null;
  pin_rev?: string | null;
}

export interface Deficiency {
  id: string;
  project_id: string;
  task_key: string | null;
  phase_key: string | null;
  title: string;
  trade: string | null;
  status: 'open' | 'fixed' | 'closed';
  due_on: string | null;
  photo_path: string | null; // older rows; copied into photos by migration 0005
  photos: string[];
  created_by: string | null;
  created_at: string;
  closed_by: string | null;
  closed_at: string | null;
  sheet_id?: string | null;
  pin_x?: number | null;
  pin_y?: number | null;
  pin_rev?: string | null;
}

/** A question Claude raised while reading a sheet, optionally with where on the sheet it is. */
export type SheetQuestion = string | { text: string; box?: Box };
export const questionText = (q: SheetQuestion) => (typeof q === 'string' ? q : q.text);
export const questionBox = (q: SheetQuestion): Box | undefined => (typeof q === 'string' ? undefined : q.box);

/** A document or photo attached to a Client or Demo record (stored in project-files). */
export interface FileRef {
  path: string;
  name: string;
  type?: string;
  size?: number;
  uploaded_at: string;
}

// ---- Client tab ---------------------------------------------------------
export interface Stakeholder {
  id: string;
  role: string;
  name: string;
  company?: string;
  phone?: string;
  email?: string;
  notes?: string;
}

export type QuoteStatus = 'estimate' | 'quoted' | 'approved' | 'ordered' | 'paid' | 'declined';

/** One budget line: a material or scope item with its quote and documents. */
export interface QuoteItem {
  id: string;
  category: string;
  item: string;
  supplier?: string;
  amount?: number | null;
  status: QuoteStatus;
  notes?: string;
  files: FileRef[];
}

export interface ClientInfo {
  budget: number | null; // contract value or the client's target budget
  notes: string;
  stakeholders: Stakeholder[];
  quotes: QuoteItem[];
  files: FileRef[]; // general budget and contract documents
}

// ---- Demo tab -----------------------------------------------------------
export type DemoStatus = 'todo' | 'requested' | 'scheduled' | 'done' | 'na';

export interface Disconnect {
  id: string;
  service: string; // Hydro, Gas, Water, ...
  provider?: string;
  status: DemoStatus;
  requested_on?: string | null;
  done_on?: string | null;
  reference?: string; // work order, ticket or account number
  notes?: string;
  files: FileRef[];
}

export interface MeterReturn {
  status: 'todo' | 'removed' | 'returned' | 'na';
  serial?: string;
  final_reading?: string;
  removed_on?: string | null;
  returned_on?: string | null;
  returned_to?: string;
  receipt?: string;
  notes?: string;
  files: FileRef[];
}

export interface SewerScope {
  scoped_on?: string | null;
  company?: string;
  condition?: 'unknown' | 'good' | 'repair' | 'replace';
  material?: string;
  length?: string;
  findings?: string;
  video_url?: string;
  files: FileRef[];
}

export interface DemoInfo {
  disconnects: Disconnect[];
  meter: MeterReturn;
  sewer: SewerScope;
}

export interface Profile {
  id: string;
  full_name: string | null;
  company: string | null;
}

export interface ProjectBundle {
  project: Project;
  sheets: Sheet[];
  tasks: Record<string, TaskState>;
  insps: Record<string, Inspection>;
  contacts: Contact[];
  notes: Note[];
  defs: Deficiency[];
  profiles: Record<string, Profile>;
}
