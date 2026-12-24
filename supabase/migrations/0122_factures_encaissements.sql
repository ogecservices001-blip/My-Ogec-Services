create table if not exists public.factures (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  annee integer not null,
  chrono integer not null,
  type text not null default 'facture' check (type in ('facture', 'avoir')),
  facture_origine_id uuid references public.factures(id) on delete set null,
  facture_origine_numero text not null default '',
  date_facture date not null,
  echeance date not null,
  site_id uuid references public.sites(id) on delete set null,
  n_affaire text not null default '',
  client_nom text not null default '',
  site_nom text not null default '',
  pole text not null default '',
  libelle text not null default '',
  objets jsonb not null default '[]'::jsonb,
  montant_ht numeric(12, 2) not null default 0,
  taux_tva numeric(5, 2) not null default 8.5,
  montant_ttc numeric(12, 2) not null default 0,
  retenue_garantie numeric(12, 2) not null default 0,
  net_a_payer numeric(12, 2) not null default 0,
  observations text not null default '',
  cree_par text not null default '',
  created_at timestamptz not null default now(),
  unique (annee, chrono)
);

create index if not exists factures_site_idx on public.factures (site_id);
create index if not exists factures_origine_idx on public.factures (facture_origine_id);
create index if not exists factures_date_idx on public.factures (date_facture);

alter table public.factures enable row level security;
drop policy if exists "factures admin" on public.factures;
create policy "factures admin" on public.factures for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.encaissements (
  id uuid primary key default gen_random_uuid(),
  facture_id uuid not null references public.factures(id) on delete cascade,
  date_encaissement date not null,
  montant numeric(12, 2) not null,
  mode text not null default 'virement' check (mode in ('virement', 'cheque', 'especes', 'traite', 'autre')),
  banque text not null default '',
  reference text not null default '',
  saisi_par text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists encaissements_facture_idx on public.encaissements (facture_id);

alter table public.encaissements enable row level security;
drop policy if exists "encaissements admin" on public.encaissements;
create policy "encaissements admin" on public.encaissements for all using (public.is_admin()) with check (public.is_admin());

create or replace function public.rendre_chrono(p_cle text, p_annee integer, p_valeur integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Réservé au bureau';
  end if;
  update public.compteurs set valeur = valeur - 1 where cle = p_cle and annee = p_annee and valeur = p_valeur;
  return found;
end;
$$;

grant execute on function public.rendre_chrono(text, integer, integer) to authenticated;
