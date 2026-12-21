alter table public.devis
  add column facturation_partielle boolean not null default false,
  add column lignes_non_facturees jsonb not null default '[]'::jsonb,
  add column motif_facturation_partielle text not null default '',
  add column montant_facture numeric;
