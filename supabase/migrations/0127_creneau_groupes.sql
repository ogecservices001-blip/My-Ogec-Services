alter table public.creneaux_planning drop column groupe;
alter table public.creneaux_planning add column groupes text[] not null default '{}';
