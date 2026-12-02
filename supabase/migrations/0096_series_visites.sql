-- Un site peut avoir plusieurs fréquences d'entretien : une série de visites
-- par fréquence. Un créneau ou un BI porte sa visite principale
-- (visite_numero / visite_total) et, si d'autres séries tombent en même
-- temps, leurs visites dans autres_series : [{"numero": 1, "total": 12}].
alter table public.creneaux_planning add column autres_series jsonb not null default '[]'::jsonb;
alter table public.bons_intervention add column autres_series jsonb not null default '[]'::jsonb;

-- Les périodes existantes sont celles de la série principale : leur nombre
-- par site et par année est la fréquence de cette série.
alter table public.periodes_visites add column visite_total int;
update public.periodes_visites p
set visite_total = c.n
from (select site_id, annee, count(*) as n from public.periodes_visites group by site_id, annee) c
where c.site_id = p.site_id and c.annee = p.annee;
alter table public.periodes_visites alter column visite_total set not null;
alter table public.periodes_visites add check (visite_total between 1 and 12);
alter table public.periodes_visites drop constraint periodes_visites_site_id_annee_visite_numero_key;
alter table public.periodes_visites add constraint periodes_visites_serie_key unique (site_id, annee, visite_total, visite_numero);
