alter table public.demandes_depannage
  add column sans_suite_motif text not null default '',
  add column sans_suite_le timestamptz,
  add column sans_suite_par uuid references public.profiles(id) on delete set null;
