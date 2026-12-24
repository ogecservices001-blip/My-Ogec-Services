create table if not exists public.relances_factures (
  id uuid primary key default gen_random_uuid(),
  facture_id uuid not null references public.factures(id) on delete cascade,
  niveau integer not null check (niveau between 1 and 3),
  relance_le date not null,
  canal text not null default 'mail' check (canal in ('mail', 'courrier', 'telephone')),
  destinataires text not null default '',
  note text not null default '',
  par text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists relances_factures_facture_idx on public.relances_factures (facture_id);

alter table public.relances_factures enable row level security;
drop policy if exists "relances factures admin" on public.relances_factures;
create policy "relances factures admin" on public.relances_factures for all using (public.is_admin()) with check (public.is_admin());
