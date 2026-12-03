alter table public.devis
  add column if not exists facture_numero text not null default '',
  add column if not exists facture_le date;

alter table public.bons_intervention
  add column if not exists facture_numero text not null default '',
  add column if not exists facture_le date;
