alter table public.demandes_depannage
  add column equipements_supplementaires uuid[] not null default '{}';
