alter table public.creneaux_planning
  add column demande_nature text not null default '',
  add column demande_objet text not null default '',
  add column demande_contact text not null default '';
