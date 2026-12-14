alter table public.fournisseurs add column if not exists code_commande text not null default '';

alter table public.commandes_fournisseur
  add column if not exists code_fournisseur text not null default '',
  add column if not exists annee_chrono text not null default '';

update public.fournisseurs set code_commande = 'FRA' where nom = 'FRANCE AIR' and code_commande = '';
update public.fournisseurs set code_commande = 'MCF' where nom = 'MCF OI' and code_commande = '';
update public.fournisseurs set code_commande = 'GFF' where nom in ('GFOI Nord', 'GFOI Ouest', 'GFOI Sud') and code_commande = '';
update public.fournisseurs set code_commande = 'CLIM+' where nom = 'CLIMPLUS' and code_commande = '';
update public.fournisseurs set code_commande = 'AERO' where nom = 'AEROLIK' and code_commande = '';
update public.fournisseurs set code_commande = 'AIRDB' where nom = 'AIR dB' and code_commande = '';
update public.fournisseurs set code_commande = 'DMP' where nom = 'DMP LOC' and code_commande = '';
update public.fournisseurs set code_commande = 'ECONCEPT' where nom = 'ENERGIE CONCEPT' and code_commande = '';
update public.fournisseurs set code_commande = 'ETT' where nom = 'ETT' and code_commande = '';
update public.fournisseurs set code_commande = 'FRI' where nom = 'FRITEC' and code_commande = '';
update public.fournisseurs set code_commande = 'GFR' where nom = 'GFR' and code_commande = '';
update public.fournisseurs set code_commande = 'HASA' where nom = 'HASA' and code_commande = '';
update public.fournisseurs set code_commande = 'LDC' where nom = 'LDC REUNION' and code_commande = '';
update public.fournisseurs set code_commande = 'REX' where nom = 'REXAIR' and code_commande = '';
update public.fournisseurs set code_commande = 'ROL' where upper(nom) like 'ROLESCO%' and code_commande = '';
