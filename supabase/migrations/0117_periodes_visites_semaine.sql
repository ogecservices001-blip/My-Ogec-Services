alter table public.periodes_visites
  add column semaine int check (semaine between 1 and 53);
