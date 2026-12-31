export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      abonnements_push: {
        Row: {
          appareil: string
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          appareil?: string
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          profile_id: string
        }
        Update: {
          appareil?: string
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "abonnements_push_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      acces_clients: {
        Row: {
          active_par: string
          created_at: string
          derniere_connexion: string | null
          email: string
          id: string
          invite_le: string | null
          nom: string
          revoque_le: string | null
          site_id: string
        }
        ComputedFields: never
        Insert: {
          active_par?: string
          created_at?: string
          derniere_connexion?: string | null
          email: string
          id?: string
          invite_le?: string | null
          nom?: string
          revoque_le?: string | null
          site_id: string
        }
        Update: {
          active_par?: string
          created_at?: string
          derniere_connexion?: string | null
          email?: string
          id?: string
          invite_le?: string | null
          nom?: string
          revoque_le?: string | null
          site_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "acces_clients_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acces_clients_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      accords_devis: {
        Row: {
          devis_id: string
          email: string
          id: string
          nom: string
          numero_devis: string
          pdf_chemin: string
          qualite: string
          signe_le: string
        }
        ComputedFields: never
        Insert: {
          devis_id: string
          email: string
          id?: string
          nom: string
          numero_devis: string
          pdf_chemin?: string
          qualite?: string
          signe_le?: string
        }
        Update: {
          devis_id?: string
          email?: string
          id?: string
          nom?: string
          numero_devis?: string
          pdf_chemin?: string
          qualite?: string
          signe_le?: string
        }
        Relationships: [
          {
            foreignKeyName: "accords_devis_devis_id_fkey"
            columns: ["devis_id"]
            isOneToOne: false
            referencedRelation: "devis"
            referencedColumns: ["id"]
          },
        ]
      }
      affaires: {
        Row: {
          created_at: string
          date_commande_client: string
          designation_prestations: string
          email_responsable_contrat: string
          id: string
          legacy_id: string | null
          nature: string
          numero_commande_client: string
          numero_devis: string
          site_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_commande_client?: string
          designation_prestations?: string
          email_responsable_contrat?: string
          id?: string
          legacy_id?: string | null
          nature?: string
          numero_commande_client?: string
          numero_devis?: string
          site_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_commande_client?: string
          designation_prestations?: string
          email_responsable_contrat?: string
          id?: string
          legacy_id?: string | null
          nature?: string
          numero_commande_client?: string
          numero_devis?: string
          site_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "affaires_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affaires_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      bi_modeles: {
        Row: {
          champs: NonNullable<Json>
          checklist: NonNullable<Json>
          created_at: string
          id: string
          pole: string
          texte_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          champs?: NonNullable<Json>
          checklist?: NonNullable<Json>
          created_at?: string
          id?: string
          pole: string
          texte_type?: string
          updated_at?: string
        }
        Update: {
          champs?: NonNullable<Json>
          checklist?: NonNullable<Json>
          created_at?: string
          id?: string
          pole?: string
          texte_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      bons_intervention: {
        Row: {
          adresse: string
          autres_series: NonNullable<Json>
          checklist_values: NonNullable<Json>
          chrono: number
          classement: string
          cle_envoi: string | null
          client_nom: string
          compte_rendu: string
          controle_desenfumage_fait: boolean
          created_at: string
          created_by: string
          creneau_id: string | null
          date_debut: string
          date_fin: string
          date_intervention: string
          date_signature: string
          depannage_id: string | null
          devis_date_commande_client: string
          devis_date_devis: string
          devis_id: string | null
          devis_numero: string
          devis_objet: string
          devis_reference_client: string
          email: string
          entretien_groupes: string[]
          entretien_non_desservis: NonNullable<Json>
          equipement_groupe: string
          equipement_id: string | null
          equipement_localisation: string
          equipement_nom: string
          equipement_numero: string
          etat_equipement: NonNullable<Json>
          facture_le: string | null
          facture_numero: string
          forfait_deplacement_facture: string
          heure_debut: string
          heure_fin: string
          heures_jours: NonNullable<Json>
          history: NonNullable<Json>
          hors_contrat: boolean
          id: string
          interventions_supplementaires: NonNullable<Json>
          json_storage_path: string
          legacy_id: string | null
          materiel_champs_en_tete: NonNullable<Json>
          materiel_type_equipement_id: string | null
          modele_champs: NonNullable<Json>
          mois_facturation: string
          nombre_deplacements: number
          note_interne: string
          numero: string
          numero_devis: string
          numero_provisoire: boolean
          obs_bureau: string
          obs_client: string
          obs_tech: string
          pdf_storage_path: string
          photos: NonNullable<Json>
          pole: string
          pole_principal: string
          prestas: NonNullable<Json>
          rapport_client_notifie_le: string | null
          envoye_client_le: string | null
          envoye_client_a: string
          sig_client: string
          sig_tech: string
          signataire: string
          signataire_tel_fixe: string
          signataire_tel_portable: string
          site: string
          site_id: string | null
          statut: string
          taux_horaire_facture: string
          technicien_signataire: string
          techniciens: string[]
          temps_passe: string
          updated_at: string
          visite_annee: number | null
          visite_numero: number | null
          visite_total: number | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string
          autres_series?: NonNullable<Json>
          checklist_values?: NonNullable<Json>
          chrono?: number
          classement?: string
          cle_envoi?: string | null
          client_nom?: string
          compte_rendu?: string
          controle_desenfumage_fait?: boolean
          created_at?: string
          created_by?: string
          creneau_id?: string | null
          date_debut?: string
          date_fin?: string
          date_intervention?: string
          date_signature?: string
          depannage_id?: string | null
          devis_date_commande_client?: string
          devis_date_devis?: string
          devis_id?: string | null
          devis_numero?: string
          devis_objet?: string
          devis_reference_client?: string
          email?: string
          entretien_groupes?: string[]
          entretien_non_desservis?: NonNullable<Json>
          equipement_groupe?: string
          equipement_id?: string | null
          equipement_localisation?: string
          equipement_nom?: string
          equipement_numero?: string
          etat_equipement?: NonNullable<Json>
          facture_le?: string | null
          facture_numero?: string
          forfait_deplacement_facture?: string
          heure_debut?: string
          heure_fin?: string
          heures_jours?: NonNullable<Json>
          history?: NonNullable<Json>
          hors_contrat?: boolean
          id?: string
          interventions_supplementaires?: NonNullable<Json>
          json_storage_path?: string
          legacy_id?: string | null
          materiel_champs_en_tete?: NonNullable<Json>
          materiel_type_equipement_id?: string | null
          modele_champs?: NonNullable<Json>
          mois_facturation?: string
          nombre_deplacements?: number
          note_interne?: string
          numero?: string
          numero_devis?: string
          numero_provisoire?: boolean
          obs_bureau?: string
          obs_client?: string
          obs_tech?: string
          pdf_storage_path?: string
          photos?: NonNullable<Json>
          pole?: string
          pole_principal?: string
          prestas?: NonNullable<Json>
          rapport_client_notifie_le?: string | null
          envoye_client_le?: string | null
          envoye_client_a?: string
          sig_client?: string
          sig_tech?: string
          signataire?: string
          signataire_tel_fixe?: string
          signataire_tel_portable?: string
          site?: string
          site_id?: string | null
          statut?: string
          taux_horaire_facture?: string
          technicien_signataire?: string
          techniciens?: string[]
          temps_passe?: string
          updated_at?: string
          visite_annee?: number | null
          visite_numero?: number | null
          visite_total?: number | null
        }
        Update: {
          adresse?: string
          autres_series?: NonNullable<Json>
          checklist_values?: NonNullable<Json>
          chrono?: number
          classement?: string
          cle_envoi?: string | null
          client_nom?: string
          compte_rendu?: string
          controle_desenfumage_fait?: boolean
          created_at?: string
          created_by?: string
          creneau_id?: string | null
          date_debut?: string
          date_fin?: string
          date_intervention?: string
          date_signature?: string
          depannage_id?: string | null
          devis_date_commande_client?: string
          devis_date_devis?: string
          devis_id?: string | null
          devis_numero?: string
          devis_objet?: string
          devis_reference_client?: string
          email?: string
          entretien_groupes?: string[]
          entretien_non_desservis?: NonNullable<Json>
          equipement_groupe?: string
          equipement_id?: string | null
          equipement_localisation?: string
          equipement_nom?: string
          equipement_numero?: string
          etat_equipement?: NonNullable<Json>
          facture_le?: string | null
          facture_numero?: string
          forfait_deplacement_facture?: string
          heure_debut?: string
          heure_fin?: string
          heures_jours?: NonNullable<Json>
          history?: NonNullable<Json>
          hors_contrat?: boolean
          id?: string
          interventions_supplementaires?: NonNullable<Json>
          json_storage_path?: string
          legacy_id?: string | null
          materiel_champs_en_tete?: NonNullable<Json>
          materiel_type_equipement_id?: string | null
          modele_champs?: NonNullable<Json>
          mois_facturation?: string
          nombre_deplacements?: number
          note_interne?: string
          numero?: string
          numero_devis?: string
          numero_provisoire?: boolean
          obs_bureau?: string
          obs_client?: string
          obs_tech?: string
          pdf_storage_path?: string
          photos?: NonNullable<Json>
          pole?: string
          pole_principal?: string
          prestas?: NonNullable<Json>
          rapport_client_notifie_le?: string | null
          envoye_client_le?: string | null
          envoye_client_a?: string
          sig_client?: string
          sig_tech?: string
          signataire?: string
          signataire_tel_fixe?: string
          signataire_tel_portable?: string
          site?: string
          site_id?: string | null
          statut?: string
          taux_horaire_facture?: string
          technicien_signataire?: string
          techniciens?: string[]
          temps_passe?: string
          updated_at?: string
          visite_annee?: number | null
          visite_numero?: number | null
          visite_total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bons_intervention_creneau_id_fkey"
            columns: ["creneau_id"]
            isOneToOne: false
            referencedRelation: "creneaux_planning"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bons_intervention_depannage_id_fkey"
            columns: ["depannage_id"]
            isOneToOne: false
            referencedRelation: "demandes_depannage"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bons_intervention_devis_id_fkey"
            columns: ["devis_id"]
            isOneToOne: false
            referencedRelation: "devis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bons_intervention_equipement_id_fkey"
            columns: ["equipement_id"]
            isOneToOne: false
            referencedRelation: "equipements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bons_intervention_materiel_type_equipement_id_fkey"
            columns: ["materiel_type_equipement_id"]
            isOneToOne: false
            referencedRelation: "types_equipement"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bons_intervention_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bons_intervention_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      cerfa_compteurs: {
        Row: {
          annee: number
          valeur: number
        }
        ComputedFields: never
        Insert: {
          annee: number
          valeur?: number
        }
        Update: {
          annee?: number
          valeur?: number
        }
        Relationships: []
      }
      cerfa_detecteurs: {
        Row: {
          created_at: string
          date_controle: string
          id: string
          reference: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_controle: string
          id?: string
          reference: string
        }
        Update: {
          created_at?: string
          date_controle?: string
          id?: string
          reference?: string
        }
        Relationships: []
      }
      cerfas: {
        Row: {
          annee: number
          chrono: number
          cle_envoi: string | null
          client_nom: string
          created_at: string
          created_by: string | null
          date_controle: string
          date_prochain_controle: string | null
          donnees: NonNullable<Json>
          envoye_a: string
          envoye_le: string | null
          equipement_id: string | null
          equipement_nom: string
          fiche_no: string
          id: string
          n_affaire: string
          numero: string
          operateur_nom: string
          pdf_path: string
          qte_chargees_maintenance: number | null
          qte_chargees_neufs: number | null
          qte_recup_hors_usage: number | null
          qte_recup_maintenance: number | null
          signataire_email: string
          signataire_nom: string
          signataire_qualite: string
          site_id: string | null
          site_nom: string
        }
        ComputedFields: never
        Insert: {
          annee: number
          chrono: number
          cle_envoi?: string | null
          client_nom?: string
          created_at?: string
          created_by?: string | null
          date_controle: string
          date_prochain_controle?: string | null
          donnees?: NonNullable<Json>
          envoye_a?: string
          envoye_le?: string | null
          equipement_id?: string | null
          equipement_nom?: string
          fiche_no: string
          id?: string
          n_affaire?: string
          numero: string
          operateur_nom?: string
          pdf_path?: string
          qte_chargees_maintenance?: number | null
          qte_chargees_neufs?: number | null
          qte_recup_hors_usage?: number | null
          qte_recup_maintenance?: number | null
          signataire_email?: string
          signataire_nom?: string
          signataire_qualite?: string
          site_id?: string | null
          site_nom?: string
        }
        Update: {
          annee?: number
          chrono?: number
          cle_envoi?: string | null
          client_nom?: string
          created_at?: string
          created_by?: string | null
          date_controle?: string
          date_prochain_controle?: string | null
          donnees?: NonNullable<Json>
          envoye_a?: string
          envoye_le?: string | null
          equipement_id?: string | null
          equipement_nom?: string
          fiche_no?: string
          id?: string
          n_affaire?: string
          numero?: string
          operateur_nom?: string
          pdf_path?: string
          qte_chargees_maintenance?: number | null
          qte_chargees_neufs?: number | null
          qte_recup_hors_usage?: number | null
          qte_recup_maintenance?: number | null
          signataire_email?: string
          signataire_nom?: string
          signataire_qualite?: string
          site_id?: string | null
          site_nom?: string
        }
        Relationships: [
          {
            foreignKeyName: "cerfas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cerfas_equipement_id_fkey"
            columns: ["equipement_id"]
            isOneToOne: false
            referencedRelation: "equipements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cerfas_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cerfas_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      commandes_fournisseur: {
        Row: {
          adresse_livraison: string
          annee_chrono: string
          annexes: NonNullable<Json>
          ar_fichiers: NonNullable<Json>
          ar_fournisseur: string
          brouillon: boolean
          chrono_fournisseur: number
          code_fournisseur: string
          conditions_paiement: string
          created_at: string
          date_commande: string
          date_livraison_prevue: string
          devis_fournisseur_date: string
          devis_fournisseur_numero: string
          devis_id: string | null
          envoyee_le: string
          fournisseur_id: string
          id: string
          incoterm: string
          interlocuteur: NonNullable<Json>
          lignes: NonNullable<Json>
          livre: boolean
          numero: string
          observations: string
          port: string
          redacteur: string
          relance: string
          taux_tva: number
          tva_non_applicable: boolean
          type_commande: string
          updated_at: string
          validite_offre: string
        }
        ComputedFields: never
        Insert: {
          adresse_livraison?: string
          annee_chrono?: string
          annexes?: NonNullable<Json>
          ar_fichiers?: NonNullable<Json>
          ar_fournisseur?: string
          brouillon?: boolean
          chrono_fournisseur?: number
          code_fournisseur?: string
          conditions_paiement?: string
          created_at?: string
          date_commande?: string
          date_livraison_prevue?: string
          devis_fournisseur_date?: string
          devis_fournisseur_numero?: string
          devis_id?: string | null
          envoyee_le?: string
          fournisseur_id: string
          id?: string
          incoterm?: string
          interlocuteur?: NonNullable<Json>
          lignes?: NonNullable<Json>
          livre?: boolean
          numero?: string
          observations?: string
          port?: string
          redacteur?: string
          relance?: string
          taux_tva?: number
          tva_non_applicable?: boolean
          type_commande?: string
          updated_at?: string
          validite_offre?: string
        }
        Update: {
          adresse_livraison?: string
          annee_chrono?: string
          annexes?: NonNullable<Json>
          ar_fichiers?: NonNullable<Json>
          ar_fournisseur?: string
          brouillon?: boolean
          chrono_fournisseur?: number
          code_fournisseur?: string
          conditions_paiement?: string
          created_at?: string
          date_commande?: string
          date_livraison_prevue?: string
          devis_fournisseur_date?: string
          devis_fournisseur_numero?: string
          devis_id?: string | null
          envoyee_le?: string
          fournisseur_id?: string
          id?: string
          incoterm?: string
          interlocuteur?: NonNullable<Json>
          lignes?: NonNullable<Json>
          livre?: boolean
          numero?: string
          observations?: string
          port?: string
          redacteur?: string
          relance?: string
          taux_tva?: number
          tva_non_applicable?: boolean
          type_commande?: string
          updated_at?: string
          validite_offre?: string
        }
        Relationships: [
          {
            foreignKeyName: "commandes_fournisseur_devis_id_fkey"
            columns: ["devis_id"]
            isOneToOne: false
            referencedRelation: "devis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commandes_fournisseur_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
        ]
      }
      compteurs: {
        Row: {
          annee: number
          cle: string
          valeur: number
        }
        ComputedFields: never
        Insert: {
          annee: number
          cle: string
          valeur?: number
        }
        Update: {
          annee?: number
          cle?: string
          valeur?: number
        }
        Relationships: []
      }
      connexions_clients: {
        Row: {
          created_at: string
          email: string
          expire_le: string
          id: string
          jeton_hash: string
          revoque_le: string | null
          type: string
          utilise_le: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          expire_le: string
          id?: string
          jeton_hash: string
          revoque_le?: string | null
          type: string
          utilise_le?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          expire_le?: string
          id?: string
          jeton_hash?: string
          revoque_le?: string | null
          type?: string
          utilise_le?: string | null
        }
        Relationships: []
      }
      courriers: {
        Row: {
          correspondant: string
          created_at: string
          created_by: string
          date_courrier: string | null
          fichier_nom: string
          fichier_path: string
          id: string
          objet: string
          sens: string
          site_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          correspondant?: string
          created_at?: string
          created_by?: string
          date_courrier?: string | null
          fichier_nom?: string
          fichier_path: string
          id?: string
          objet?: string
          sens: string
          site_id: string
          updated_at?: string
        }
        Update: {
          correspondant?: string
          created_at?: string
          created_by?: string
          date_courrier?: string | null
          fichier_nom?: string
          fichier_path?: string
          id?: string
          objet?: string
          sens?: string
          site_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "courriers_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courriers_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      creneau_techniciens: {
        Row: {
          created_at: string
          creneau_id: string
          technicien_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creneau_id: string
          technicien_id: string
        }
        Update: {
          created_at?: string
          creneau_id?: string
          technicien_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creneau_techniciens_creneau_id_fkey"
            columns: ["creneau_id"]
            isOneToOne: false
            referencedRelation: "creneaux_planning"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creneau_techniciens_technicien_id_fkey"
            columns: ["technicien_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      creneaux_planning: {
        Row: {
          annule: boolean
          autres_series: NonNullable<Json>
          client_nom: string
          created_at: string
          created_by: string | null
          date: string
          demande_contact: string
          demande_nature: string
          demande_objet: string
          devis_id: string | null
          groupes: string[]
          heure_debut: string | null
          heures_prevues: number
          id: string
          observations: string
          poste_hors_client_id: string | null
          site: string
          site_id: string | null
          tache_commande_id: string | null
          tache_commentaire: string
          tache_contact: string
          tache_description: string
          tache_equipement_id: string | null
          tache_faite_le: string | null
          tache_faite_par: string
          tache_fournisseur_id: string | null
          tache_site_id: string | null
          tache_type: string
          updated_at: string
          visite_annee: number | null
          visite_numero: number | null
          visite_total: number | null
        }
        ComputedFields: never
        Insert: {
          annule?: boolean
          autres_series?: NonNullable<Json>
          client_nom?: string
          created_at?: string
          created_by?: string | null
          date: string
          demande_contact?: string
          demande_nature?: string
          demande_objet?: string
          devis_id?: string | null
          groupes?: string[]
          heure_debut?: string | null
          heures_prevues: number
          id?: string
          observations?: string
          poste_hors_client_id?: string | null
          site?: string
          site_id?: string | null
          tache_commande_id?: string | null
          tache_commentaire?: string
          tache_contact?: string
          tache_description?: string
          tache_equipement_id?: string | null
          tache_faite_le?: string | null
          tache_faite_par?: string
          tache_fournisseur_id?: string | null
          tache_site_id?: string | null
          tache_type?: string
          updated_at?: string
          visite_annee?: number | null
          visite_numero?: number | null
          visite_total?: number | null
        }
        Update: {
          annule?: boolean
          autres_series?: NonNullable<Json>
          client_nom?: string
          created_at?: string
          created_by?: string | null
          date?: string
          demande_contact?: string
          demande_nature?: string
          demande_objet?: string
          devis_id?: string | null
          groupes?: string[]
          heure_debut?: string | null
          heures_prevues?: number
          id?: string
          observations?: string
          poste_hors_client_id?: string | null
          site?: string
          site_id?: string | null
          tache_commande_id?: string | null
          tache_commentaire?: string
          tache_contact?: string
          tache_description?: string
          tache_equipement_id?: string | null
          tache_faite_le?: string | null
          tache_faite_par?: string
          tache_fournisseur_id?: string | null
          tache_site_id?: string | null
          tache_type?: string
          updated_at?: string
          visite_annee?: number | null
          visite_numero?: number | null
          visite_total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "creneaux_planning_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creneaux_planning_devis_id_fkey"
            columns: ["devis_id"]
            isOneToOne: false
            referencedRelation: "devis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creneaux_planning_poste_hors_client_id_fkey"
            columns: ["poste_hors_client_id"]
            isOneToOne: false
            referencedRelation: "postes_hors_client"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creneaux_planning_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creneaux_planning_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      demandes_depannage: {
        Row: {
          accuse_envoye_le: string | null
          avis_intervention_envoye_le: string | null
          bon_intervention_id: string | null
          client_nom: string
          client_site: string
          date_creation: string
          date_intervention_prevue: string | null
          heure_intervention_prevue: string | null
          date_traitement: string | null
          email: string
          email_prise_en_compte_envoye_le: string | null
          equipement_id: string | null
          equipement_nom: string
          equipements_supplementaires: string[]
          id: string
          intervenant_id: string | null
          legacy_id: string | null
          lieu_panne: string
          message: string
          motifs_supplementaires: string[]
          numero: string
          numero_demande_client: string
          sans_suite_le: string | null
          sans_suite_motif: string
          sans_suite_par: string | null
          site_id: string | null
          statut: Database["public"]["Enums"]["statut_depannage"]
          whatsapp_envoye_le: string | null
        }
        ComputedFields: never
        Insert: {
          accuse_envoye_le?: string | null
          avis_intervention_envoye_le?: string | null
          bon_intervention_id?: string | null
          client_nom?: string
          client_site?: string
          date_creation?: string
          date_intervention_prevue?: string | null
          heure_intervention_prevue?: string | null
          date_traitement?: string | null
          email?: string
          email_prise_en_compte_envoye_le?: string | null
          equipement_id?: string | null
          equipement_nom?: string
          equipements_supplementaires?: string[]
          id?: string
          intervenant_id?: string | null
          legacy_id?: string | null
          lieu_panne?: string
          message?: string
          motifs_supplementaires?: string[]
          numero?: string
          numero_demande_client?: string
          sans_suite_le?: string | null
          sans_suite_motif?: string
          sans_suite_par?: string | null
          site_id?: string | null
          statut?: Database["public"]["Enums"]["statut_depannage"]
          whatsapp_envoye_le?: string | null
        }
        Update: {
          accuse_envoye_le?: string | null
          avis_intervention_envoye_le?: string | null
          bon_intervention_id?: string | null
          client_nom?: string
          client_site?: string
          date_creation?: string
          date_intervention_prevue?: string | null
          heure_intervention_prevue?: string | null
          date_traitement?: string | null
          email?: string
          email_prise_en_compte_envoye_le?: string | null
          equipement_id?: string | null
          equipement_nom?: string
          equipements_supplementaires?: string[]
          id?: string
          intervenant_id?: string | null
          legacy_id?: string | null
          lieu_panne?: string
          message?: string
          motifs_supplementaires?: string[]
          numero?: string
          numero_demande_client?: string
          sans_suite_le?: string | null
          sans_suite_motif?: string
          sans_suite_par?: string | null
          site_id?: string | null
          statut?: Database["public"]["Enums"]["statut_depannage"]
          whatsapp_envoye_le?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "demandes_depannage_bon_intervention_id_fkey"
            columns: ["bon_intervention_id"]
            isOneToOne: false
            referencedRelation: "bons_intervention"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_depannage_equipement_id_fkey"
            columns: ["equipement_id"]
            isOneToOne: false
            referencedRelation: "equipements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_depannage_intervenant_id_fkey"
            columns: ["intervenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_depannage_sans_suite_par_fkey"
            columns: ["sans_suite_par"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_depannage_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_depannage_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      demandes_validation_client: {
        Row: {
          cle_intervention: string
          client_nom: string
          commentaire: string
          copies: string[]
          created_by: string | null
          creneau_ids: string[]
          date_proposee: string | null
          dates_proposees: NonNullable<Json>
          destinataire_email: string
          destinataire_nom: string
          groupe: string
          envoye_le: string
          envoi_id: string | null
          historique: NonNullable<Json>
          id: string
          jours: NonNullable<Json>
          message: string
          moment: string
          motif_remplacement: string
          objet: string
          relance1_le: string | null
          relance2_le: string | null
          reponse_le: string | null
          sans_reponse_le: string | null
          site: string
          site_id: string | null
          statut: string
          token: string
          traite_le: string | null
        }
        ComputedFields: never
        Insert: {
          cle_intervention: string
          client_nom?: string
          commentaire?: string
          copies?: string[]
          created_by?: string | null
          creneau_ids?: string[]
          date_proposee?: string | null
          dates_proposees?: NonNullable<Json>
          destinataire_email: string
          destinataire_nom?: string
          groupe?: string
          envoye_le?: string
          envoi_id?: string | null
          historique?: NonNullable<Json>
          id?: string
          jours?: NonNullable<Json>
          message?: string
          moment?: string
          motif_remplacement?: string
          objet?: string
          relance1_le?: string | null
          relance2_le?: string | null
          reponse_le?: string | null
          sans_reponse_le?: string | null
          site?: string
          site_id?: string | null
          statut?: string
          token?: string
          traite_le?: string | null
        }
        Update: {
          cle_intervention?: string
          client_nom?: string
          commentaire?: string
          copies?: string[]
          created_by?: string | null
          creneau_ids?: string[]
          date_proposee?: string | null
          dates_proposees?: NonNullable<Json>
          destinataire_email?: string
          destinataire_nom?: string
          groupe?: string
          envoye_le?: string
          envoi_id?: string | null
          historique?: NonNullable<Json>
          id?: string
          jours?: NonNullable<Json>
          message?: string
          moment?: string
          motif_remplacement?: string
          objet?: string
          relance1_le?: string | null
          relance2_le?: string | null
          reponse_le?: string | null
          sans_reponse_le?: string | null
          site?: string
          site_id?: string | null
          statut?: string
          token?: string
          traite_le?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "demandes_validation_client_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_validation_client_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_validation_client_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      devis: {
        Row: {
          annule: boolean
          bi_reference_historique: string
          commande_client: NonNullable<Json>
          commande_fournisseur_terminee: boolean
          cout_revient: NonNullable<Json>
          created_at: string
          date_commande_client: string
          date_devis: string
          date_mise_a_disposition_fourniture: string
          debours_materiel_prevu: number | null
          delai_approvisionnement: string
          bi_papier: NonNullable<Json>
          facturation_partielle: boolean
          lignes_non_facturees: NonNullable<Json>
          motif_facturation_partielle: string
          montant_facture: number | null
          devis_fournisseurs: NonNullable<Json>
          ecart_commande_confirme: boolean
          email_responsable_contrat: string
          envoyee_le: string
          equipement_id: string | null
          equipements_supplementaires: string[]
          facturable_par_bi: string
          facture_le: string | null
          facture_numero: string
          fourniture_stock_comptoir: boolean
          heures_prevues: number | null
          id: string
          indice_revision: string
          item: string
          legacy_id: string | null
          libelle: string
          lignes: NonNullable<Json>
          localisation: string
          mois_facturation: string
          montant: number | null
          montant_commande: number | null
          motif_perte: string
          nature: string
          note: string
          numero: string
          paves: NonNullable<Json>
          perdu_le: string | null
          prochaine_relance: string | null
          rappel_relance: boolean
          redacteur: string
          reference_client: string
          relances: NonNullable<Json>
          remarques: string
          remise_type: string
          remise_valeur: number | null
          signalement_bi: string
          site_id: string
          statut_commande_fournisseur: string
          updated_at: string
          validite_mois: number
        }
        ComputedFields: never
        Insert: {
          annule?: boolean
          bi_reference_historique?: string
          commande_client?: NonNullable<Json>
          commande_fournisseur_terminee?: boolean
          cout_revient?: NonNullable<Json>
          created_at?: string
          date_commande_client?: string
          date_devis?: string
          date_mise_a_disposition_fourniture?: string
          debours_materiel_prevu?: number | null
          delai_approvisionnement?: string
          bi_papier?: NonNullable<Json>
          facturation_partielle?: boolean
          lignes_non_facturees?: NonNullable<Json>
          motif_facturation_partielle?: string
          montant_facture?: number | null
          devis_fournisseurs?: NonNullable<Json>
          ecart_commande_confirme?: boolean
          email_responsable_contrat?: string
          envoyee_le?: string
          equipement_id?: string | null
          equipements_supplementaires?: string[]
          facturable_par_bi?: string
          facture_le?: string | null
          facture_numero?: string
          fourniture_stock_comptoir?: boolean
          heures_prevues?: number | null
          id?: string
          indice_revision?: string
          item?: string
          legacy_id?: string | null
          libelle?: string
          lignes?: NonNullable<Json>
          localisation?: string
          mois_facturation?: string
          montant?: number | null
          montant_commande?: number | null
          motif_perte?: string
          nature?: string
          note?: string
          numero?: string
          paves?: NonNullable<Json>
          perdu_le?: string | null
          prochaine_relance?: string | null
          rappel_relance?: boolean
          redacteur?: string
          reference_client?: string
          relances?: NonNullable<Json>
          remarques?: string
          remise_type?: string
          remise_valeur?: number | null
          signalement_bi?: string
          site_id: string
          statut_commande_fournisseur?: string
          updated_at?: string
          validite_mois?: number
        }
        Update: {
          annule?: boolean
          bi_reference_historique?: string
          commande_client?: NonNullable<Json>
          commande_fournisseur_terminee?: boolean
          cout_revient?: NonNullable<Json>
          created_at?: string
          date_commande_client?: string
          date_devis?: string
          date_mise_a_disposition_fourniture?: string
          debours_materiel_prevu?: number | null
          delai_approvisionnement?: string
          bi_papier?: NonNullable<Json>
          facturation_partielle?: boolean
          lignes_non_facturees?: NonNullable<Json>
          motif_facturation_partielle?: string
          montant_facture?: number | null
          devis_fournisseurs?: NonNullable<Json>
          ecart_commande_confirme?: boolean
          email_responsable_contrat?: string
          envoyee_le?: string
          equipement_id?: string | null
          equipements_supplementaires?: string[]
          facturable_par_bi?: string
          facture_le?: string | null
          facture_numero?: string
          fourniture_stock_comptoir?: boolean
          heures_prevues?: number | null
          id?: string
          indice_revision?: string
          item?: string
          legacy_id?: string | null
          libelle?: string
          lignes?: NonNullable<Json>
          localisation?: string
          mois_facturation?: string
          montant?: number | null
          montant_commande?: number | null
          motif_perte?: string
          nature?: string
          note?: string
          numero?: string
          paves?: NonNullable<Json>
          perdu_le?: string | null
          prochaine_relance?: string | null
          rappel_relance?: boolean
          redacteur?: string
          reference_client?: string
          relances?: NonNullable<Json>
          remarques?: string
          remise_type?: string
          remise_valeur?: number | null
          signalement_bi?: string
          site_id?: string
          statut_commande_fournisseur?: string
          updated_at?: string
          validite_mois?: number
        }
        Relationships: [
          {
            foreignKeyName: "devis_equipement_id_fkey"
            columns: ["equipement_id"]
            isOneToOne: false
            referencedRelation: "equipements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devis_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devis_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      devis_revisions: {
        Row: {
          created_at: string
          devis_id: string
          donnees: NonNullable<Json>
          id: string
          indice: string
          numero: string
          revise_par: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          devis_id: string
          donnees: NonNullable<Json>
          id?: string
          indice?: string
          numero: string
          revise_par?: string
        }
        Update: {
          created_at?: string
          devis_id?: string
          donnees?: NonNullable<Json>
          id?: string
          indice?: string
          numero?: string
          revise_par?: string
        }
        Relationships: [
          {
            foreignKeyName: "devis_revisions_devis_id_fkey"
            columns: ["devis_id"]
            isOneToOne: false
            referencedRelation: "devis"
            referencedColumns: ["id"]
          },
        ]
      }
      equipements: {
        Row: {
          a_valider: boolean
          champs_en_tete: NonNullable<Json>
          code_qr: string
          created_at: string
          groupe: string
          hors_contrat: boolean
          id: string
          informations_internes: string
          legacy_id: string | null
          localisation: string
          nom: string
          numero_equipement: string
          remarque_technicien: string
          remarques_techniciens: string
          site_id: string
          type_equipement_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          a_valider?: boolean
          champs_en_tete?: NonNullable<Json>
          code_qr?: string
          created_at?: string
          groupe?: string
          hors_contrat?: boolean
          id?: string
          informations_internes?: string
          legacy_id?: string | null
          localisation?: string
          nom?: string
          numero_equipement?: string
          remarque_technicien?: string
          remarques_techniciens?: string
          site_id: string
          type_equipement_id: string
          updated_at?: string
        }
        Update: {
          a_valider?: boolean
          champs_en_tete?: NonNullable<Json>
          code_qr?: string
          created_at?: string
          groupe?: string
          hors_contrat?: boolean
          id?: string
          informations_internes?: string
          legacy_id?: string | null
          localisation?: string
          nom?: string
          numero_equipement?: string
          remarque_technicien?: string
          remarques_techniciens?: string
          site_id?: string
          type_equipement_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipements_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipements_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipements_type_equipement_id_fkey"
            columns: ["type_equipement_id"]
            isOneToOne: false
            referencedRelation: "types_equipement"
            referencedColumns: ["id"]
          },
        ]
      }
      factures_preparees: {
        Row: {
          cle: string
          contenu: NonNullable<Json>
          id: string
          modifie_par: string
          objets: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cle: string
          contenu?: NonNullable<Json>
          id?: string
          modifie_par?: string
          objets?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          cle?: string
          contenu?: NonNullable<Json>
          id?: string
          modifie_par?: string
          objets?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      fournisseurs: {
        Row: {
          adresse: string
          bic: string
          cgv_maj_le: string | null
          cgv_path: string | null
          cgv_recues: string
          code_commande: string
          code_postal: string
          commune: string
          complement_adresse: string
          created_at: string
          delai_paiement: string
          fiche_maj_le: string
          forme_juridique: string
          iban: string
          id: string
          interlocuteurs: NonNullable<Json>
          legacy_id: string | null
          localisation: string
          mode_reglement: string
          nature_fourniture: string
          nom: string
          produits_cles: string
          raison_sociale_exacte: string
          rcs_rm: string
          remarques: string
          siren: string
          siret: string
          site_web: string
          tva_intracom: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adresse?: string
          bic?: string
          cgv_maj_le?: string | null
          cgv_path?: string | null
          cgv_recues?: string
          code_commande?: string
          code_postal?: string
          commune?: string
          complement_adresse?: string
          created_at?: string
          delai_paiement?: string
          fiche_maj_le?: string
          forme_juridique?: string
          iban?: string
          id?: string
          interlocuteurs?: NonNullable<Json>
          legacy_id?: string | null
          localisation?: string
          mode_reglement?: string
          nature_fourniture?: string
          nom?: string
          produits_cles?: string
          raison_sociale_exacte?: string
          rcs_rm?: string
          remarques?: string
          siren?: string
          siret?: string
          site_web?: string
          tva_intracom?: string
          updated_at?: string
        }
        Update: {
          adresse?: string
          bic?: string
          cgv_maj_le?: string | null
          cgv_path?: string | null
          cgv_recues?: string
          code_commande?: string
          code_postal?: string
          commune?: string
          complement_adresse?: string
          created_at?: string
          delai_paiement?: string
          fiche_maj_le?: string
          forme_juridique?: string
          iban?: string
          id?: string
          interlocuteurs?: NonNullable<Json>
          legacy_id?: string | null
          localisation?: string
          mode_reglement?: string
          nature_fourniture?: string
          nom?: string
          produits_cles?: string
          raison_sociale_exacte?: string
          rcs_rm?: string
          remarques?: string
          siren?: string
          siret?: string
          site_web?: string
          tva_intracom?: string
          updated_at?: string
        }
        Relationships: []
      }
      imports_equipements_temp: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          lignes: NonNullable<Json>
          site_ids: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          lignes: NonNullable<Json>
          site_ids: string[]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          lignes?: NonNullable<Json>
          site_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "imports_equipements_temp_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      incidents: {
        Row: {
          created_at: string
          detail: string
          id: string
          lien: string
          objet_id: string | null
          objet_type: string
          resolu_le: string | null
          resolu_par: string
          source: string
          titre: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string
          id?: string
          lien?: string
          objet_id?: string | null
          objet_type?: string
          resolu_le?: string | null
          resolu_par?: string
          source: string
          titre: string
        }
        Update: {
          created_at?: string
          detail?: string
          id?: string
          lien?: string
          objet_id?: string | null
          objet_type?: string
          resolu_le?: string | null
          resolu_par?: string
          source?: string
          titre?: string
        }
        Relationships: []
      }
      jours_feries: {
        Row: {
          created_at: string
          cree_par_admin: boolean
          date: string
          libelle: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cree_par_admin?: boolean
          date: string
          libelle?: string
        }
        Update: {
          created_at?: string
          cree_par_admin?: boolean
          date?: string
          libelle?: string
        }
        Relationships: []
      }
      periodes_visites: {
        Row: {
          annee: number
          id: string
          mois_debut: number
          mois_fin: number
          origine: string
          site_id: string
          updated_at: string
          visite_numero: number
          visite_total: number
          semaine: number | null
        }
        ComputedFields: never
        Insert: {
          annee: number
          id?: string
          mois_debut: number
          mois_fin: number
          origine?: string
          site_id: string
          updated_at?: string
          visite_numero: number
          visite_total: number
          semaine?: number | null
        }
        Update: {
          annee?: number
          id?: string
          mois_debut?: number
          mois_fin?: number
          origine?: string
          site_id?: string
          updated_at?: string
          visite_numero?: number
          visite_total?: number
          semaine?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "periodes_visites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "periodes_visites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      postes_hors_client: {
        Row: {
          client: string
          created_at: string
          id: string
          item: string
          numero_legacy: string
          site: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client?: string
          created_at?: string
          id?: string
          item: string
          numero_legacy?: string
          site?: string
          updated_at?: string
        }
        Update: {
          client?: string
          created_at?: string
          id?: string
          item?: string
          numero_legacy?: string
          site?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          commune_habitation: string
          created_at: string
          email_perso: string
          email_pro: string
          id: string
          legacy_id: string | null
          name: string
          portable: string
          qualite: string
          role: Database["public"]["Enums"]["user_role"]
          vehicule: string
        }
        ComputedFields: never
        Insert: {
          commune_habitation?: string
          created_at?: string
          email_perso?: string
          email_pro?: string
          id: string
          legacy_id?: string | null
          name?: string
          portable?: string
          qualite?: string
          role?: Database["public"]["Enums"]["user_role"]
          vehicule?: string
        }
        Update: {
          commune_habitation?: string
          created_at?: string
          email_perso?: string
          email_pro?: string
          id?: string
          legacy_id?: string | null
          name?: string
          portable?: string
          qualite?: string
          role?: Database["public"]["Enums"]["user_role"]
          vehicule?: string
        }
        Relationships: []
      }
      profils_mdp: {
        Row: {
          mdp_app: string
          profil_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          mdp_app?: string
          profil_id: string
          updated_at?: string
        }
        Update: {
          mdp_app?: string
          profil_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profils_mdp_profil_id_fkey"
            columns: ["profil_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      references_horaires: {
        Row: {
          created_at: string
          designation: string
          hrs_assistant_an: number
          hrs_assistant_men: number
          hrs_assistant_sem: number
          hrs_assistant_tri: number
          hrs_tech_an: number
          hrs_tech_men: number
          hrs_tech_sem: number
          hrs_tech_tri: number
          id: string
          legacy_id: string | null
          type_equipement1: string
          type_equipement2: string
          type_equipement3: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          designation?: string
          hrs_assistant_an?: number
          hrs_assistant_men?: number
          hrs_assistant_sem?: number
          hrs_assistant_tri?: number
          hrs_tech_an?: number
          hrs_tech_men?: number
          hrs_tech_sem?: number
          hrs_tech_tri?: number
          id?: string
          legacy_id?: string | null
          type_equipement1?: string
          type_equipement2?: string
          type_equipement3?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          designation?: string
          hrs_assistant_an?: number
          hrs_assistant_men?: number
          hrs_assistant_sem?: number
          hrs_assistant_tri?: number
          hrs_tech_an?: number
          hrs_tech_men?: number
          hrs_tech_sem?: number
          hrs_tech_tri?: number
          id?: string
          legacy_id?: string | null
          type_equipement1?: string
          type_equipement2?: string
          type_equipement3?: string
          updated_at?: string
        }
        Relationships: []
      }
      referentiel_pu: {
        Row: {
          created_at: string
          date_maj_tarif: string | null
          donnee1: string
          donnee2: string
          donnee3: string
          donnee4: string
          donnee5: string
          donnee6: string
          famille: string
          id: string
          mo_heures: number | null
          ordre: number
          tarif_net_ht: number | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_maj_tarif?: string | null
          donnee1?: string
          donnee2?: string
          donnee3?: string
          donnee4?: string
          donnee5?: string
          donnee6?: string
          famille?: string
          id?: string
          mo_heures?: number | null
          ordre?: number
          tarif_net_ht?: number | null
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_maj_tarif?: string | null
          donnee1?: string
          donnee2?: string
          donnee3?: string
          donnee4?: string
          donnee5?: string
          donnee6?: string
          famille?: string
          id?: string
          mo_heures?: number | null
          ordre?: number
          tarif_net_ht?: number | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      releves: {
        Row: {
          bon_intervention_id: string | null
          checklist_values: NonNullable<Json>
          cle_envoi: string | null
          created_at: string
          date: string
          equipement_id: string
          groupes_mesures: NonNullable<Json>
          id: string
          informations_internes: string
          legacy_id: string | null
          nom_tech: string
          photos: string[]
          remarque1: string
          remarque2: string
          site_id: string
          validation_fonctionnement: string | null
          visite_annee: number | null
          visite_numero: number | null
          visite_total: number | null
        }
        ComputedFields: never
        Insert: {
          bon_intervention_id?: string | null
          checklist_values?: NonNullable<Json>
          cle_envoi?: string | null
          created_at?: string
          date?: string
          equipement_id: string
          groupes_mesures?: NonNullable<Json>
          id?: string
          informations_internes?: string
          legacy_id?: string | null
          nom_tech?: string
          photos?: string[]
          remarque1?: string
          remarque2?: string
          site_id: string
          validation_fonctionnement?: string | null
          visite_annee?: number | null
          visite_numero?: number | null
          visite_total?: number | null
        }
        Update: {
          bon_intervention_id?: string | null
          checklist_values?: NonNullable<Json>
          cle_envoi?: string | null
          created_at?: string
          date?: string
          equipement_id?: string
          groupes_mesures?: NonNullable<Json>
          id?: string
          informations_internes?: string
          legacy_id?: string | null
          nom_tech?: string
          photos?: string[]
          remarque1?: string
          remarque2?: string
          site_id?: string
          validation_fonctionnement?: string | null
          visite_annee?: number | null
          visite_numero?: number | null
          visite_total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "releves_bon_intervention_id_fkey"
            columns: ["bon_intervention_id"]
            isOneToOne: false
            referencedRelation: "bons_intervention"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "releves_equipement_id_fkey"
            columns: ["equipement_id"]
            isOneToOne: false
            referencedRelation: "equipements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "releves_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "releves_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_absences_admin: {
        Row: {
          created_at: string
          date_debut: string
          date_fin: string
          id: string
          motif_id: string
          observations: string
          salarie_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_debut: string
          date_fin: string
          id?: string
          motif_id: string
          observations?: string
          salarie_id: string
        }
        Update: {
          created_at?: string
          date_debut?: string
          date_fin?: string
          id?: string
          motif_id?: string
          observations?: string
          salarie_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_absences_admin_motif_id_fkey"
            columns: ["motif_id"]
            isOneToOne: false
            referencedRelation: "rh_motifs_absence"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rh_absences_admin_salarie_id_fkey"
            columns: ["salarie_id"]
            isOneToOne: false
            referencedRelation: "rh_salaries"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_bareme_communes: {
        Row: {
          code_postal: string
          commune: string
          created_at: string
          date_valeur: string | null
          id: string
          prime_trajet: number
          prime_transport: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code_postal?: string
          commune: string
          created_at?: string
          date_valeur?: string | null
          id?: string
          prime_trajet?: number
          prime_transport?: number
          updated_at?: string
        }
        Update: {
          code_postal?: string
          commune?: string
          created_at?: string
          date_valeur?: string | null
          id?: string
          prime_trajet?: number
          prime_transport?: number
          updated_at?: string
        }
        Relationships: []
      }
      rh_clotures: {
        Row: {
          cloture_le: string
          cloture_par: string
          date_arrete: string | null
          etat: Json | null
          lignes: NonNullable<Json>
          mois: string
        }
        ComputedFields: never
        Insert: {
          cloture_le?: string
          cloture_par?: string
          date_arrete?: string | null
          etat?: Json | null
          lignes?: NonNullable<Json>
          mois: string
        }
        Update: {
          cloture_le?: string
          cloture_par?: string
          date_arrete?: string | null
          etat?: Json | null
          lignes?: NonNullable<Json>
          mois?: string
        }
        Relationships: []
      }
      rh_etats_preparatoires: {
        Row: {
          date_arrete: string | null
          mois: string
          observations: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          date_arrete?: string | null
          mois: string
          observations?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          date_arrete?: string | null
          mois?: string
          observations?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      rh_motifs_absence: {
        Row: {
          code_paie: string
          created_at: string
          exclu_comptage_heures: boolean
          exclu_panier: boolean
          id: string
          motif: string
          ordre: number
          poste_hors_client_id: string | null
        }
        ComputedFields: never
        Insert: {
          code_paie?: string
          created_at?: string
          exclu_comptage_heures?: boolean
          exclu_panier?: boolean
          id?: string
          motif: string
          ordre?: number
          poste_hors_client_id?: string | null
        }
        Update: {
          code_paie?: string
          created_at?: string
          exclu_comptage_heures?: boolean
          exclu_panier?: boolean
          id?: string
          motif?: string
          ordre?: number
          poste_hors_client_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rh_motifs_absence_poste_hors_client_id_fkey"
            columns: ["poste_hors_client_id"]
            isOneToOne: false
            referencedRelation: "postes_hors_client"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_parametres: {
        Row: {
          duree_legale_hebdo: number
          horaire_jeudi: number
          horaire_lundi: number
          horaire_mardi: number
          horaire_mercredi: number
          horaire_vendredi: number
          id: number
          jour_arrete: number
          panier_montant: number
          panier_seuil_heures: number
          plafond_hs25_hebdo: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          duree_legale_hebdo?: number
          horaire_jeudi?: number
          horaire_lundi?: number
          horaire_mardi?: number
          horaire_mercredi?: number
          horaire_vendredi?: number
          id?: number
          jour_arrete?: number
          panier_montant?: number
          panier_seuil_heures?: number
          plafond_hs25_hebdo?: number
          updated_at?: string
        }
        Update: {
          duree_legale_hebdo?: number
          horaire_jeudi?: number
          horaire_lundi?: number
          horaire_mardi?: number
          horaire_mercredi?: number
          horaire_vendredi?: number
          id?: number
          jour_arrete?: number
          panier_montant?: number
          panier_seuil_heures?: number
          plafond_hs25_hebdo?: number
          updated_at?: string
        }
        Relationships: []
      }
      rh_pointage_ajustements: {
        Row: {
          date: string
          observations: string
          profile_id: string
          updated_at: string
          vehicule_personnel: boolean
        }
        ComputedFields: never
        Insert: {
          date: string
          observations?: string
          profile_id: string
          updated_at?: string
          vehicule_personnel?: boolean
        }
        Update: {
          date?: string
          observations?: string
          profile_id?: string
          updated_at?: string
          vehicule_personnel?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "rh_pointage_ajustements_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_salaries: {
        Row: {
          actif: boolean
          categorie: string
          created_at: string
          id: string
          nom_paie: string
          profile_id: string | null
          sans_indemnites: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          categorie?: string
          created_at?: string
          id?: string
          nom_paie: string
          profile_id?: string | null
          sans_indemnites?: boolean
          updated_at?: string
        }
        Update: {
          actif?: boolean
          categorie?: string
          created_at?: string
          id?: string
          nom_paie?: string
          profile_id?: string | null
          sans_indemnites?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_salaries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signalements: {
        Row: {
          auteur_id: string
          auteur_nom: string
          created_at: string
          id: string
          menu: string
          message: string
          nature: string
          numero: string
          sous_menu: string
          traite: boolean
          type: Database["public"]["Enums"]["signalement_type"]
        }
        ComputedFields: never
        Insert: {
          auteur_id: string
          auteur_nom: string
          created_at?: string
          id?: string
          menu?: string
          message?: string
          nature?: string
          numero?: string
          sous_menu?: string
          traite?: boolean
          type: Database["public"]["Enums"]["signalement_type"]
        }
        Update: {
          auteur_id?: string
          auteur_nom?: string
          created_at?: string
          id?: string
          menu?: string
          message?: string
          nature?: string
          numero?: string
          sous_menu?: string
          traite?: boolean
          type?: Database["public"]["Enums"]["signalement_type"]
        }
        Relationships: [
          {
            foreignKeyName: "signalements_auteur_id_fkey"
            columns: ["auteur_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signalements_historique: {
        Row: {
          action: string
          auteur_nom: string
          created_at: string
          id: string
          signalement_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          auteur_nom: string
          created_at?: string
          id?: string
          signalement_id: string
        }
        Update: {
          action?: string
          auteur_nom?: string
          created_at?: string
          id?: string
          signalement_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signalements_historique_signalement_id_fkey"
            columns: ["signalement_id"]
            isOneToOne: false
            referencedRelation: "signalements"
            referencedColumns: ["id"]
          },
        ]
      }
      sites: {
        Row: {
          adresse: string
          adresse_facturation: string
          code_postal: string
          code_postal_facturation: string
          commune: string
          commune_facturation: string
          complement_adresse: string
          complement_adresse_facturation: string
          conditions_paiement: string
          courriel_interlocuteur_facturation: string
          courriel_interlocuteur_site: string
          courriel_interlocuteur_site_2: string
          courriel_interlocuteur_site_3: string
          courriel_interlocuteur_site_4: string
          courriel_responsable: string
          courriel_tiers: string
          courriel_tiers_2: string
          courriel_tiers_3: string
          courriel_tiers_4: string
          courriel_tiers_5: string
          created_at: string
          date_dernier_controle_desenfumage: string | null
          date_fin_contrat: string
          date_indice_ch: string
          date_indice_ch_prime: string
          date_indice_s: string
          date_indice_s_prime: string
          date_offre: string
          date_prise_effet_contrat: string
          date_revision: string
          delai_intervention: string
          denonciation_courrier_id: string | null
          denonciation_fin: string | null
          denonciation_le: string | null
          denonciation_motif: string
          denonciation_observation: string
          denonciation_par: string
          denonciation_saisie_par: string | null
          duree_contrat: string
          epi_specifique: string
          forfait_deplacement: string
          forfait_deplacement_revise: string
          formule_revision_depannage: string
          formule_revision_entretien: string
          freq_entretien_an: string
          freq_factu_annuelle: string
          habilitation_specifique: string
          heures_acces: string
          id: string
          interlocuteur_facturation: string
          interlocuteur_site: string
          interlocuteur_site_2: string
          interlocuteur_site_3: string
          interlocuteur_site_4: string
          interlocuteur_tiers: string
          interlocuteur_tiers_2: string
          interlocuteur_tiers_3: string
          interlocuteur_tiers_4: string
          interlocuteur_tiers_5: string
          jour_acces: string
          legacy_id: string | null
          modif_ri_ou_bg: string
          montant_contrat_av: string
          montant_contrat_av_revise: string
          moyen_acces: string
          n_affaire: string
          nb_heures_vendues: string
          nb_heures_vendues_assistant: string
          nom: string
          portable_interlocuteur_facturation: string
          portable_interlocuteur_site: string
          portable_interlocuteur_site_2: string
          portable_interlocuteur_site_3: string
          portable_interlocuteur_site_4: string
          portable_responsable: string
          portable_tiers: string
          portable_tiers_2: string
          portable_tiers_3: string
          portable_tiers_4: string
          portable_tiers_5: string
          qte_heures_programmees: string
          qte_heures_restantes: string
          qualite_interlocuteur_site: string
          qualite_interlocuteur_site_2: string
          qualite_interlocuteur_site_3: string
          qualite_interlocuteur_site_4: string
          qualite_tiers: string
          qualite_tiers_2: string
          qualite_tiers_3: string
          qualite_tiers_4: string
          qualite_tiers_5: string
          reference_offre_ogs: string
          remarques_libres: string
          responsable_contrat: string
          siret: string
          site: string
          taux_horaire_regie: string
          taux_horaire_revise: string
          taux_horaire_vendu: string
          tel_fixe_interlocuteur_facturation: string
          tel_fixe_interlocuteur_site: string
          tel_fixe_interlocuteur_site_2: string
          tel_fixe_interlocuteur_site_3: string
          tel_fixe_interlocuteur_site_4: string
          tel_fixe_responsable: string
          tel_fixe_tiers: string
          tel_fixe_tiers_2: string
          tel_fixe_tiers_3: string
          tel_fixe_tiers_4: string
          tel_fixe_tiers_5: string
          tva_intracom: string
          updated_at: string
          valeur_indice_ch: string
          valeur_indice_ch_prime: string
          valeur_indice_s: string
          valeur_indice_s_prime: string
        }
        ComputedFields: never
        Insert: {
          adresse?: string
          adresse_facturation?: string
          code_postal?: string
          code_postal_facturation?: string
          commune?: string
          commune_facturation?: string
          complement_adresse?: string
          complement_adresse_facturation?: string
          conditions_paiement?: string
          courriel_interlocuteur_facturation?: string
          courriel_interlocuteur_site?: string
          courriel_interlocuteur_site_2?: string
          courriel_interlocuteur_site_3?: string
          courriel_interlocuteur_site_4?: string
          courriel_responsable?: string
          courriel_tiers?: string
          courriel_tiers_2?: string
          courriel_tiers_3?: string
          courriel_tiers_4?: string
          courriel_tiers_5?: string
          created_at?: string
          date_dernier_controle_desenfumage?: string | null
          date_fin_contrat?: string
          date_indice_ch?: string
          date_indice_ch_prime?: string
          date_indice_s?: string
          date_indice_s_prime?: string
          date_offre?: string
          date_prise_effet_contrat?: string
          date_revision?: string
          delai_intervention?: string
          denonciation_courrier_id?: string | null
          denonciation_fin?: string | null
          denonciation_le?: string | null
          denonciation_motif?: string
          denonciation_observation?: string
          denonciation_par?: string
          denonciation_saisie_par?: string | null
          duree_contrat?: string
          epi_specifique?: string
          forfait_deplacement?: string
          forfait_deplacement_revise?: string
          formule_revision_depannage?: string
          formule_revision_entretien?: string
          freq_entretien_an?: string
          freq_factu_annuelle?: string
          habilitation_specifique?: string
          heures_acces?: string
          id?: string
          interlocuteur_facturation?: string
          interlocuteur_site?: string
          interlocuteur_site_2?: string
          interlocuteur_site_3?: string
          interlocuteur_site_4?: string
          interlocuteur_tiers?: string
          interlocuteur_tiers_2?: string
          interlocuteur_tiers_3?: string
          interlocuteur_tiers_4?: string
          interlocuteur_tiers_5?: string
          jour_acces?: string
          legacy_id?: string | null
          modif_ri_ou_bg?: string
          montant_contrat_av?: string
          montant_contrat_av_revise?: string
          moyen_acces?: string
          n_affaire?: string
          nb_heures_vendues?: string
          nb_heures_vendues_assistant?: string
          nom?: string
          portable_interlocuteur_facturation?: string
          portable_interlocuteur_site?: string
          portable_interlocuteur_site_2?: string
          portable_interlocuteur_site_3?: string
          portable_interlocuteur_site_4?: string
          portable_responsable?: string
          portable_tiers?: string
          portable_tiers_2?: string
          portable_tiers_3?: string
          portable_tiers_4?: string
          portable_tiers_5?: string
          qte_heures_programmees?: string
          qte_heures_restantes?: string
          qualite_interlocuteur_site?: string
          qualite_interlocuteur_site_2?: string
          qualite_interlocuteur_site_3?: string
          qualite_interlocuteur_site_4?: string
          qualite_tiers?: string
          qualite_tiers_2?: string
          qualite_tiers_3?: string
          qualite_tiers_4?: string
          qualite_tiers_5?: string
          reference_offre_ogs?: string
          remarques_libres?: string
          responsable_contrat?: string
          siret?: string
          site?: string
          taux_horaire_regie?: string
          taux_horaire_revise?: string
          taux_horaire_vendu?: string
          tel_fixe_interlocuteur_facturation?: string
          tel_fixe_interlocuteur_site?: string
          tel_fixe_interlocuteur_site_2?: string
          tel_fixe_interlocuteur_site_3?: string
          tel_fixe_interlocuteur_site_4?: string
          tel_fixe_responsable?: string
          tel_fixe_tiers?: string
          tel_fixe_tiers_2?: string
          tel_fixe_tiers_3?: string
          tel_fixe_tiers_4?: string
          tel_fixe_tiers_5?: string
          tva_intracom?: string
          updated_at?: string
          valeur_indice_ch?: string
          valeur_indice_ch_prime?: string
          valeur_indice_s?: string
          valeur_indice_s_prime?: string
        }
        Update: {
          adresse?: string
          adresse_facturation?: string
          code_postal?: string
          code_postal_facturation?: string
          commune?: string
          commune_facturation?: string
          complement_adresse?: string
          complement_adresse_facturation?: string
          conditions_paiement?: string
          courriel_interlocuteur_facturation?: string
          courriel_interlocuteur_site?: string
          courriel_interlocuteur_site_2?: string
          courriel_interlocuteur_site_3?: string
          courriel_interlocuteur_site_4?: string
          courriel_responsable?: string
          courriel_tiers?: string
          courriel_tiers_2?: string
          courriel_tiers_3?: string
          courriel_tiers_4?: string
          courriel_tiers_5?: string
          created_at?: string
          date_dernier_controle_desenfumage?: string | null
          date_fin_contrat?: string
          date_indice_ch?: string
          date_indice_ch_prime?: string
          date_indice_s?: string
          date_indice_s_prime?: string
          date_offre?: string
          date_prise_effet_contrat?: string
          date_revision?: string
          delai_intervention?: string
          denonciation_courrier_id?: string | null
          denonciation_fin?: string | null
          denonciation_le?: string | null
          denonciation_motif?: string
          denonciation_observation?: string
          denonciation_par?: string
          denonciation_saisie_par?: string | null
          duree_contrat?: string
          epi_specifique?: string
          forfait_deplacement?: string
          forfait_deplacement_revise?: string
          formule_revision_depannage?: string
          formule_revision_entretien?: string
          freq_entretien_an?: string
          freq_factu_annuelle?: string
          habilitation_specifique?: string
          heures_acces?: string
          id?: string
          interlocuteur_facturation?: string
          interlocuteur_site?: string
          interlocuteur_site_2?: string
          interlocuteur_site_3?: string
          interlocuteur_site_4?: string
          interlocuteur_tiers?: string
          interlocuteur_tiers_2?: string
          interlocuteur_tiers_3?: string
          interlocuteur_tiers_4?: string
          interlocuteur_tiers_5?: string
          jour_acces?: string
          legacy_id?: string | null
          modif_ri_ou_bg?: string
          montant_contrat_av?: string
          montant_contrat_av_revise?: string
          moyen_acces?: string
          n_affaire?: string
          nb_heures_vendues?: string
          nb_heures_vendues_assistant?: string
          nom?: string
          portable_interlocuteur_facturation?: string
          portable_interlocuteur_site?: string
          portable_interlocuteur_site_2?: string
          portable_interlocuteur_site_3?: string
          portable_interlocuteur_site_4?: string
          portable_responsable?: string
          portable_tiers?: string
          portable_tiers_2?: string
          portable_tiers_3?: string
          portable_tiers_4?: string
          portable_tiers_5?: string
          qte_heures_programmees?: string
          qte_heures_restantes?: string
          qualite_interlocuteur_site?: string
          qualite_interlocuteur_site_2?: string
          qualite_interlocuteur_site_3?: string
          qualite_interlocuteur_site_4?: string
          qualite_tiers?: string
          qualite_tiers_2?: string
          qualite_tiers_3?: string
          qualite_tiers_4?: string
          qualite_tiers_5?: string
          reference_offre_ogs?: string
          remarques_libres?: string
          responsable_contrat?: string
          siret?: string
          site?: string
          taux_horaire_regie?: string
          taux_horaire_revise?: string
          taux_horaire_vendu?: string
          tel_fixe_interlocuteur_facturation?: string
          tel_fixe_interlocuteur_site?: string
          tel_fixe_interlocuteur_site_2?: string
          tel_fixe_interlocuteur_site_3?: string
          tel_fixe_interlocuteur_site_4?: string
          tel_fixe_responsable?: string
          tel_fixe_tiers?: string
          tel_fixe_tiers_2?: string
          tel_fixe_tiers_3?: string
          tel_fixe_tiers_4?: string
          tel_fixe_tiers_5?: string
          tva_intracom?: string
          updated_at?: string
          valeur_indice_ch?: string
          valeur_indice_ch_prime?: string
          valeur_indice_s?: string
          valeur_indice_s_prime?: string
        }
        Relationships: [
          {
            foreignKeyName: "sites_denonciation_courrier_id_fkey"
            columns: ["denonciation_courrier_id"]
            isOneToOne: false
            referencedRelation: "courriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_denonciation_saisie_par_fkey"
            columns: ["denonciation_saisie_par"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      types_equipement: {
        Row: {
          champs_en_tete_supplementaires: NonNullable<Json>
          champs_listes: NonNullable<Json>
          checklist: NonNullable<Json>
          code: string
          created_at: string
          groupes_mesures: NonNullable<Json>
          id: string
          nom: string
          type_equipement1_fixe: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          champs_en_tete_supplementaires?: NonNullable<Json>
          champs_listes?: NonNullable<Json>
          checklist?: NonNullable<Json>
          code?: string
          created_at?: string
          groupes_mesures?: NonNullable<Json>
          id: string
          nom?: string
          type_equipement1_fixe?: string
          updated_at?: string
        }
        Update: {
          champs_en_tete_supplementaires?: NonNullable<Json>
          champs_listes?: NonNullable<Json>
          checklist?: NonNullable<Json>
          code?: string
          created_at?: string
          groupes_mesures?: NonNullable<Json>
          id?: string
          nom?: string
          type_equipement1_fixe?: string
          updated_at?: string
        }
        Relationships: []
      }
      visites_entretien: {
        Row: {
          annee: number
          bon_intervention_id: string
          created_at: string
          date: string
          equipement_id: string
          id: string
          site_id: string
          visite_numero: number
          visite_total: number
        }
        ComputedFields: never
        Insert: {
          annee: number
          bon_intervention_id: string
          created_at?: string
          date: string
          equipement_id: string
          id?: string
          site_id: string
          visite_numero: number
          visite_total: number
        }
        Update: {
          annee?: number
          bon_intervention_id?: string
          created_at?: string
          date?: string
          equipement_id?: string
          id?: string
          site_id?: string
          visite_numero?: number
          visite_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "visites_entretien_bon_intervention_id_fkey"
            columns: ["bon_intervention_id"]
            isOneToOne: false
            referencedRelation: "bons_intervention"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visites_entretien_equipement_id_fkey"
            columns: ["equipement_id"]
            isOneToOne: false
            referencedRelation: "equipements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visites_entretien_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visites_entretien_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites_view"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      sites_view: {
        Row: {
          adresse: string | null
          adresse_facturation: string | null
          code_postal: string | null
          code_postal_facturation: string | null
          commune: string | null
          commune_facturation: string | null
          complement_adresse: string | null
          complement_adresse_facturation: string | null
          conditions_paiement: string | null
          courriel_interlocuteur_facturation: string | null
          courriel_interlocuteur_site: string | null
          courriel_interlocuteur_site_2: string | null
          courriel_interlocuteur_site_3: string | null
          courriel_interlocuteur_site_4: string | null
          courriel_responsable: string | null
          courriel_tiers: string | null
          courriel_tiers_2: string | null
          courriel_tiers_3: string | null
          courriel_tiers_4: string | null
          courriel_tiers_5: string | null
          created_at: string | null
          date_dernier_controle_desenfumage: string | null
          date_fin_contrat: string | null
          date_indice_ch: string | null
          date_indice_ch_prime: string | null
          date_indice_s: string | null
          date_indice_s_prime: string | null
          date_offre: string | null
          date_prise_effet_contrat: string | null
          date_revision: string | null
          delai_intervention: string | null
          denonciation_courrier_id: string | null
          denonciation_fin: string | null
          denonciation_le: string | null
          denonciation_motif: string | null
          denonciation_observation: string | null
          denonciation_par: string | null
          denonciation_saisie_par: string | null
          duree_contrat: string | null
          epi_specifique: string | null
          forfait_deplacement: string | null
          forfait_deplacement_revise: string | null
          formule_revision_depannage: string | null
          formule_revision_entretien: string | null
          freq_entretien_an: string | null
          freq_factu_annuelle: string | null
          habilitation_specifique: string | null
          heures_acces: string | null
          hors_contrat: boolean | null
          id: string | null
          interlocuteur_facturation: string | null
          interlocuteur_site: string | null
          interlocuteur_site_2: string | null
          interlocuteur_site_3: string | null
          interlocuteur_site_4: string | null
          interlocuteur_tiers: string | null
          interlocuteur_tiers_2: string | null
          interlocuteur_tiers_3: string | null
          interlocuteur_tiers_4: string | null
          interlocuteur_tiers_5: string | null
          jour_acces: string | null
          legacy_id: string | null
          modif_ri_ou_bg: string | null
          montant_contrat_av: string | null
          montant_contrat_av_revise: string | null
          moyen_acces: string | null
          n_affaire: string | null
          nb_heures_vendues: string | null
          nb_heures_vendues_assistant: string | null
          nom: string | null
          portable_interlocuteur_facturation: string | null
          portable_interlocuteur_site: string | null
          portable_interlocuteur_site_2: string | null
          portable_interlocuteur_site_3: string | null
          portable_interlocuteur_site_4: string | null
          portable_responsable: string | null
          portable_tiers: string | null
          portable_tiers_2: string | null
          portable_tiers_3: string | null
          portable_tiers_4: string | null
          portable_tiers_5: string | null
          qte_heures_programmees: string | null
          qte_heures_restantes: string | null
          qualite_interlocuteur_site: string | null
          qualite_interlocuteur_site_2: string | null
          qualite_interlocuteur_site_3: string | null
          qualite_interlocuteur_site_4: string | null
          qualite_tiers: string | null
          qualite_tiers_2: string | null
          qualite_tiers_3: string | null
          qualite_tiers_4: string | null
          qualite_tiers_5: string | null
          reference_offre_ogs: string | null
          remarques_libres: string | null
          responsable_contrat: string | null
          siret: string | null
          site: string | null
          taux_horaire_regie: string | null
          taux_horaire_revise: string | null
          taux_horaire_vendu: string | null
          tel_fixe_interlocuteur_facturation: string | null
          tel_fixe_interlocuteur_site: string | null
          tel_fixe_interlocuteur_site_2: string | null
          tel_fixe_interlocuteur_site_3: string | null
          tel_fixe_interlocuteur_site_4: string | null
          tel_fixe_responsable: string | null
          tel_fixe_tiers: string | null
          tel_fixe_tiers_2: string | null
          tel_fixe_tiers_3: string | null
          tel_fixe_tiers_4: string | null
          tel_fixe_tiers_5: string | null
          tva_intracom: string | null
          updated_at: string | null
          valeur_indice_ch: string | null
          valeur_indice_ch_prime: string | null
          valeur_indice_s: string | null
          valeur_indice_s_prime: string | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          adresse_facturation?: string | null
          code_postal?: string | null
          code_postal_facturation?: string | null
          commune?: string | null
          commune_facturation?: string | null
          complement_adresse?: string | null
          complement_adresse_facturation?: string | null
          conditions_paiement?: string | null
          courriel_interlocuteur_facturation?: string | null
          courriel_interlocuteur_site?: string | null
          courriel_interlocuteur_site_2?: string | null
          courriel_interlocuteur_site_3?: string | null
          courriel_interlocuteur_site_4?: string | null
          courriel_responsable?: string | null
          courriel_tiers?: string | null
          courriel_tiers_2?: string | null
          courriel_tiers_3?: string | null
          courriel_tiers_4?: string | null
          courriel_tiers_5?: string | null
          created_at?: string | null
          date_dernier_controle_desenfumage?: string | null
          date_fin_contrat?: string | null
          date_indice_ch?: string | null
          date_indice_ch_prime?: string | null
          date_indice_s?: string | null
          date_indice_s_prime?: string | null
          date_offre?: string | null
          date_prise_effet_contrat?: string | null
          date_revision?: string | null
          delai_intervention?: string | null
          denonciation_courrier_id?: string | null
          denonciation_fin?: string | null
          denonciation_le?: string | null
          denonciation_motif?: string | null
          denonciation_observation?: string | null
          denonciation_par?: string | null
          denonciation_saisie_par?: string | null
          duree_contrat?: string | null
          epi_specifique?: string | null
          forfait_deplacement?: string | null
          forfait_deplacement_revise?: string | null
          formule_revision_depannage?: string | null
          formule_revision_entretien?: string | null
          freq_entretien_an?: string | null
          freq_factu_annuelle?: string | null
          habilitation_specifique?: string | null
          heures_acces?: string | null
          hors_contrat?: never
          id?: string | null
          interlocuteur_facturation?: string | null
          interlocuteur_site?: string | null
          interlocuteur_site_2?: string | null
          interlocuteur_site_3?: string | null
          interlocuteur_site_4?: string | null
          interlocuteur_tiers?: string | null
          interlocuteur_tiers_2?: string | null
          interlocuteur_tiers_3?: string | null
          interlocuteur_tiers_4?: string | null
          interlocuteur_tiers_5?: string | null
          jour_acces?: string | null
          legacy_id?: string | null
          modif_ri_ou_bg?: string | null
          montant_contrat_av?: string | null
          montant_contrat_av_revise?: string | null
          moyen_acces?: string | null
          n_affaire?: string | null
          nb_heures_vendues?: string | null
          nb_heures_vendues_assistant?: string | null
          nom?: string | null
          portable_interlocuteur_facturation?: string | null
          portable_interlocuteur_site?: string | null
          portable_interlocuteur_site_2?: string | null
          portable_interlocuteur_site_3?: string | null
          portable_interlocuteur_site_4?: string | null
          portable_responsable?: string | null
          portable_tiers?: string | null
          portable_tiers_2?: string | null
          portable_tiers_3?: string | null
          portable_tiers_4?: string | null
          portable_tiers_5?: string | null
          qte_heures_programmees?: string | null
          qte_heures_restantes?: string | null
          qualite_interlocuteur_site?: string | null
          qualite_interlocuteur_site_2?: string | null
          qualite_interlocuteur_site_3?: string | null
          qualite_interlocuteur_site_4?: string | null
          qualite_tiers?: string | null
          qualite_tiers_2?: string | null
          qualite_tiers_3?: string | null
          qualite_tiers_4?: string | null
          qualite_tiers_5?: string | null
          reference_offre_ogs?: string | null
          remarques_libres?: string | null
          responsable_contrat?: string | null
          siret?: string | null
          site?: string | null
          taux_horaire_regie?: string | null
          taux_horaire_revise?: string | null
          taux_horaire_vendu?: string | null
          tel_fixe_interlocuteur_facturation?: string | null
          tel_fixe_interlocuteur_site?: string | null
          tel_fixe_interlocuteur_site_2?: string | null
          tel_fixe_interlocuteur_site_3?: string | null
          tel_fixe_interlocuteur_site_4?: string | null
          tel_fixe_responsable?: string | null
          tel_fixe_tiers?: string | null
          tel_fixe_tiers_2?: string | null
          tel_fixe_tiers_3?: string | null
          tel_fixe_tiers_4?: string | null
          tel_fixe_tiers_5?: string | null
          tva_intracom?: string | null
          updated_at?: string | null
          valeur_indice_ch?: string | null
          valeur_indice_ch_prime?: string | null
          valeur_indice_s?: string | null
          valeur_indice_s_prime?: string | null
        }
        Update: {
          adresse?: string | null
          adresse_facturation?: string | null
          code_postal?: string | null
          code_postal_facturation?: string | null
          commune?: string | null
          commune_facturation?: string | null
          complement_adresse?: string | null
          complement_adresse_facturation?: string | null
          conditions_paiement?: string | null
          courriel_interlocuteur_facturation?: string | null
          courriel_interlocuteur_site?: string | null
          courriel_interlocuteur_site_2?: string | null
          courriel_interlocuteur_site_3?: string | null
          courriel_interlocuteur_site_4?: string | null
          courriel_responsable?: string | null
          courriel_tiers?: string | null
          courriel_tiers_2?: string | null
          courriel_tiers_3?: string | null
          courriel_tiers_4?: string | null
          courriel_tiers_5?: string | null
          created_at?: string | null
          date_dernier_controle_desenfumage?: string | null
          date_fin_contrat?: string | null
          date_indice_ch?: string | null
          date_indice_ch_prime?: string | null
          date_indice_s?: string | null
          date_indice_s_prime?: string | null
          date_offre?: string | null
          date_prise_effet_contrat?: string | null
          date_revision?: string | null
          delai_intervention?: string | null
          denonciation_courrier_id?: string | null
          denonciation_fin?: string | null
          denonciation_le?: string | null
          denonciation_motif?: string | null
          denonciation_observation?: string | null
          denonciation_par?: string | null
          denonciation_saisie_par?: string | null
          duree_contrat?: string | null
          epi_specifique?: string | null
          forfait_deplacement?: string | null
          forfait_deplacement_revise?: string | null
          formule_revision_depannage?: string | null
          formule_revision_entretien?: string | null
          freq_entretien_an?: string | null
          freq_factu_annuelle?: string | null
          habilitation_specifique?: string | null
          heures_acces?: string | null
          hors_contrat?: never
          id?: string | null
          interlocuteur_facturation?: string | null
          interlocuteur_site?: string | null
          interlocuteur_site_2?: string | null
          interlocuteur_site_3?: string | null
          interlocuteur_site_4?: string | null
          interlocuteur_tiers?: string | null
          interlocuteur_tiers_2?: string | null
          interlocuteur_tiers_3?: string | null
          interlocuteur_tiers_4?: string | null
          interlocuteur_tiers_5?: string | null
          jour_acces?: string | null
          legacy_id?: string | null
          modif_ri_ou_bg?: string | null
          montant_contrat_av?: string | null
          montant_contrat_av_revise?: string | null
          moyen_acces?: string | null
          n_affaire?: string | null
          nb_heures_vendues?: string | null
          nb_heures_vendues_assistant?: string | null
          nom?: string | null
          portable_interlocuteur_facturation?: string | null
          portable_interlocuteur_site?: string | null
          portable_interlocuteur_site_2?: string | null
          portable_interlocuteur_site_3?: string | null
          portable_interlocuteur_site_4?: string | null
          portable_responsable?: string | null
          portable_tiers?: string | null
          portable_tiers_2?: string | null
          portable_tiers_3?: string | null
          portable_tiers_4?: string | null
          portable_tiers_5?: string | null
          qte_heures_programmees?: string | null
          qte_heures_restantes?: string | null
          qualite_interlocuteur_site?: string | null
          qualite_interlocuteur_site_2?: string | null
          qualite_interlocuteur_site_3?: string | null
          qualite_interlocuteur_site_4?: string | null
          qualite_tiers?: string | null
          qualite_tiers_2?: string | null
          qualite_tiers_3?: string | null
          qualite_tiers_4?: string | null
          qualite_tiers_5?: string | null
          reference_offre_ogs?: string | null
          remarques_libres?: string | null
          responsable_contrat?: string | null
          siret?: string | null
          site?: string | null
          taux_horaire_regie?: string | null
          taux_horaire_revise?: string | null
          taux_horaire_vendu?: string | null
          tel_fixe_interlocuteur_facturation?: string | null
          tel_fixe_interlocuteur_site?: string | null
          tel_fixe_interlocuteur_site_2?: string | null
          tel_fixe_interlocuteur_site_3?: string | null
          tel_fixe_interlocuteur_site_4?: string | null
          tel_fixe_responsable?: string | null
          tel_fixe_tiers?: string | null
          tel_fixe_tiers_2?: string | null
          tel_fixe_tiers_3?: string | null
          tel_fixe_tiers_4?: string | null
          tel_fixe_tiers_5?: string | null
          tva_intracom?: string | null
          updated_at?: string | null
          valeur_indice_ch?: string | null
          valeur_indice_ch_prime?: string | null
          valeur_indice_s?: string | null
          valeur_indice_s_prime?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sites_denonciation_courrier_id_fkey"
            columns: ["denonciation_courrier_id"]
            isOneToOne: false
            referencedRelation: "courriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_denonciation_saisie_par_fkey"
            columns: ["denonciation_saisie_par"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      ajouter_marque_famille: {
        Args: { p_marque: string; p_type_id: string }
        Returns: undefined
      }
      cerfa_ajouter_signataire: {
        Args: {
          p_email: string
          p_nom: string
          p_qualite: string
          p_site: string
        }
        Returns: number
      }
      cerfa_prochain_chrono: { Args: { p_annee: number }; Returns: number }
      dernieres_connexions: {
        Args: Record<PropertyKey, never>
        Returns: {
          appareil: string
          derniere: string
          user_id: string
        }[]
      }
      est_technicien_du_creneau: {
        Args: { p_creneau_id: string }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      prochain_chrono: {
        Args: { p_annee: number; p_cle: string }
        Returns: number
      }
    }
    Enums: {
      signalement_type: "bug" | "suggestion" | "remarque"
      statut_depannage: "nouvelle" | "traitee"
      user_role: "admin" | "technicien" | "en_attente" | "client"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      signalement_type: ["bug", "suggestion", "remarque"],
      statut_depannage: ["nouvelle", "traitee"],
      user_role: ["admin", "technicien", "en_attente", "client"],
    },
  },
} as const
