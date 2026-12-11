"use client";

import { createContext, useContext } from "react";

/// Photos déjà prises (ex. celles d'un BI) proposées au bouton OCR des
/// champs d'équipement, en plus de l'appareil photo et de la galerie.
export type PhotosOcr = {
  photos: { chemin: string; libelle: string }[];
  urlDe: (chemin: string) => Promise<string | null>;
  lire: (chemin: string) => Promise<{ ok: true; lignes: string[] } | { ok: false; erreur: string }>;
};

export const PhotosOcrContext = createContext<PhotosOcr | null>(null);

export const usePhotosOcr = () => useContext(PhotosOcrContext);
