alter table public.bons_intervention
  add column if not exists devis_objet text not null default '';
