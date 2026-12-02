-- Client tab and Demo tab (components/ClientView.tsx, components/DemoView.tsx).
-- projects.client: { budget, notes, stakeholders: [...], quotes: [...], files: [...] }
-- projects.demo:   { disconnects: [...], meter: {...}, sewer: {...} }
-- Shapes are in lib/types.ts (ClientInfo, DemoInfo). Covered by the existing projects
-- policies (members read and update). Attached files live in project-files under
-- <project_id>/client/... and <project_id>/demo/..., covered by the existing storage policies.

alter table public.projects add column if not exists client jsonb not null default '{}'::jsonb;
alter table public.projects add column if not exists demo jsonb not null default '{}'::jsonb;

-- Quotes and scope reports arrive as Word, Excel and CSV files as well as PDFs and photos.
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv'
]
where id = 'project-files';
