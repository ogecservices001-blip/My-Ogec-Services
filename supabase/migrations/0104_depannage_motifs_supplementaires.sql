alter table public.demandes_depannage
  add column motifs_supplementaires text[] not null default '{}';
