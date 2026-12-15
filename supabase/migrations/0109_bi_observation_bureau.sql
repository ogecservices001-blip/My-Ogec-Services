alter table public.bons_intervention
  add column if not exists obs_bureau text not null default '';
