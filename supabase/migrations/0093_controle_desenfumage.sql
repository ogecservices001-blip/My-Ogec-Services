-- Contrôle de désenfumage : une date par site (tout le site est contrôlé
-- d'un coup, une fois par an), et une case dans le BI d'entretien qui la
-- met à jour à la validation du bureau.
alter table public.sites
  add column date_dernier_controle_desenfumage date;

alter table public.bons_intervention
  add column controle_desenfumage_fait boolean not null default false;
