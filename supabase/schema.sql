-- ContentOS: Datenbank für den Abgleich zwischen deinen Geräten.
-- So geht es: in Supabase links „SQL Editor“ öffnen, alles hier einfügen, „Run“ drücken. Mehrmals ausführen schadet nicht.
--
-- Drei Grundsätze:
-- 1. Jeder angemeldete Nutzer sieht nur seine eigenen Einträge (RLS). Wer nicht angemeldet ist, sieht nichts.
-- 2. Nummern und Zeiten vergibt die Datenbank, nicht das Gerät. Eine falsch gestellte Uhr richtet deshalb nichts an.
-- 3. Kein Gerät kann eine Zeile endgültig löschen. Gelöschtes bleibt als leere Zeile stehen, damit die anderen Geräte davon erfahren.

-- Ein Eintrag ist ein Post, ein Projekt und so weiter. doc enthält den Inhalt als JSON-Text, leer heißt gelöscht.
create table if not exists public.entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  col text not null check (col in ('projects', 'posts', 'stats', 'formats', 'inspo', 'config')),
  id text not null check (id ~ '^[A-Za-z0-9_@+][A-Za-z0-9_.@+-]{0,149}$'),
  doc text check (octet_length(doc) <= 4200000),
  device text check (char_length(device) <= 80),
  rev bigint not null default 1,          -- zählt pro Eintrag hoch. Wer mit einer alten Nummer schreibt, wird abgewiesen
  seq bigint not null default 0,          -- zählt pro Nutzer hoch. Geräte fragen: „Was kam nach Nummer 812?“
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, col, id)
);
create index if not exists entries_seq on public.entries (user_id, seq);

-- Der Zähler pro Nutzer. epoch ändert sich, wenn jemand die Datenbank neu anlegt. Daran merken Geräte, dass sie von vorn anfangen müssen
create table if not exists public.sync_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  seq bigint not null default 0,
  epoch uuid not null default gen_random_uuid()
);

-- Vergibt bei jedem Schreiben die Nummern. Der Zähler bleibt bis zum Ende des Schreibvorgangs gesperrt,
-- deshalb kann nie eine kleinere Nummer nach einer größeren erscheinen und übersehen werden.
create or replace function public.entries_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id; new.col := old.col; new.id := old.id;
    new.rev := old.rev + 1;
  else
    new.user_id := coalesce(auth.uid(), new.user_id);
    new.rev := 1;
  end if;
  insert into public.sync_state as s (user_id, seq) values (new.user_id, 1)
    on conflict (user_id) do update set seq = s.seq + 1
    returning s.seq into new.seq;
  new.updated_at := now();
  new.deleted_at := case when new.doc is null then now() end;
  return new;
end $$;
revoke all on function public.entries_stamp() from public, anon, authenticated;

drop trigger if exists entries_stamp on public.entries;
create trigger entries_stamp before insert or update on public.entries
  for each row execute function public.entries_stamp();

-- Zugriff: erst alles wegnehmen, dann genau das Nötige erlauben
alter table public.entries enable row level security;
alter table public.sync_state enable row level security;
revoke all on public.entries, public.sync_state from public, anon, authenticated;
grant select on public.entries, public.sync_state to authenticated;
grant insert (col, id, doc, device), update (doc, device) on public.entries to authenticated;

drop policy if exists "eigene lesen" on public.entries;
create policy "eigene lesen" on public.entries for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "eigene anlegen" on public.entries;
create policy "eigene anlegen" on public.entries for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "eigene ändern" on public.entries;
create policy "eigene ändern" on public.entries for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "eigenen Zähler lesen" on public.sync_state;
create policy "eigenen Zähler lesen" on public.sync_state for select to authenticated using (user_id = (select auth.uid()));

-- Bilder: ein privater Speicher, jeder Nutzer hat darin einen eigenen Ordner. Bilder werden nie überschrieben, deshalb nur lesen und anlegen
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('contentos', 'contentos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "ContentOS: eigene Bilder lesen" on storage.objects;
create policy "ContentOS: eigene Bilder lesen" on storage.objects for select to authenticated
  using (bucket_id = 'contentos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "ContentOS: eigene Bilder anlegen" on storage.objects;
create policy "ContentOS: eigene Bilder anlegen" on storage.objects for insert to authenticated
  with check (bucket_id = 'contentos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Damit die Schnittstelle die neuen Tabellen sofort kennt
notify pgrst, 'reload schema';
