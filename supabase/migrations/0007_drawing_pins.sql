-- Pins on drawings: notes, designer questions and deficiencies can sit on a spot on a sheet.
-- pin_x / pin_y are fractions of the sheet image (0 = left/top, 1 = right/bottom), so a pin
-- stays put at any zoom. pin_rev is the sheet revision when it was pinned, so a pin on an
-- older revision can be flagged for a check. Removing a sheet keeps the note, unpinned.
-- Questions also record who recorded the answer, and when.

alter table public.notes
  add column sheet_id uuid references public.sheets(id) on delete set null,
  add column pin_x real check (pin_x between 0 and 1),
  add column pin_y real check (pin_y between 0 and 1),
  add column pin_rev text,
  add column answered_by uuid references auth.users(id),
  add column answered_at timestamptz;

alter table public.deficiencies
  add column sheet_id uuid references public.sheets(id) on delete set null,
  add column pin_x real check (pin_x between 0 and 1),
  add column pin_y real check (pin_y between 0 and 1),
  add column pin_rev text;

create index on public.notes(sheet_id) where sheet_id is not null;
create index on public.deficiencies(sheet_id) where sheet_id is not null;
