create table if not exists public.factures_preparees (
  id uuid primary key default gen_random_uuid(),
  cle text not null unique,
  objets jsonb not null default '[]'::jsonb,
  contenu jsonb not null default '{}'::jsonb,
  modifie_par text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.factures_preparees enable row level security;

drop policy if exists "factures preparees admin" on public.factures_preparees;
create policy "factures preparees admin" on public.factures_preparees for all using (public.is_admin()) with check (public.is_admin());
