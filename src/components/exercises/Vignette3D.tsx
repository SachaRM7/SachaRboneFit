"use client";
import { useState, type ReactNode } from "react";
import { vignette3d } from "@/lib/exercises-3d";

/**
 * L'image fixe du mouvement 3D, pour les listes. Décorative : le nom de
 * l'exercice est écrit à côté. `secours` revient si l'image ne se charge pas.
 */
export function Vignette3D({ id, secours, className }: { id: string; secours: ReactNode; className?: string }) {
  const [cassee, setCassee] = useState(false);
  if (cassee) return secours;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      // L'image peut avoir échoué avant que React n'écoute `onError` : on regarde aussi au montage.
      ref={(image) => { if (image?.complete && image.naturalWidth === 0) setCassee(true); }}
      src={vignette3d(id)} alt="" decoding="async" className={className} onError={() => setCassee(true)}
    />
  );
}
