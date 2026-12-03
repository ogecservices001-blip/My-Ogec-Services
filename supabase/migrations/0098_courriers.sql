-- Courriers échangés avec un client (Envois / Réception), rangés par site :
-- PDF dans un stockage privé, date, objet et correspondant lus à l'import.
-- Réservé au bureau.
create table public.courriers (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  sens text not null check (sens in ('envoi', 'reception')),
  date_courrier date,
  objet text not null default '',
  correspondant text not null default '',
  fichier_path text not null,
  fichier_nom text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index courriers_site_idx on public.courriers (site_id, sens);

alter table public.courriers enable row level security;
create policy "courriers_admin" on public.courriers for all using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public)
  values ('courriers', 'courriers', false)
  on conflict (id) do nothing;

create policy "courriers_admin_select" on storage.objects
  for select using (bucket_id = 'courriers' and public.is_admin());
create policy "courriers_admin_insert" on storage.objects
  for insert with check (bucket_id = 'courriers' and public.is_admin());
create policy "courriers_admin_delete" on storage.objects
  for delete using (bucket_id = 'courriers' and public.is_admin());
