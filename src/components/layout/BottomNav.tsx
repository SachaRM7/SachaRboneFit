"use client";
import Link, { useLinkStatus } from "next/link";
import { Fragment, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import {
  CalendrierJour,
  CourbeCadre,
  Barbell,
  SlidersHorizontal,
  CalendarRange,
  BookOpen,
  MapPin,
  Activity,
  ArrowUpRight,
} from "@/components/ui/icons";
import { useCoach } from "@/components/coach/ContexteCoach";

const ONGLETS = [
  { href: "/dashboard", label: "Aujourd’hui", icon: CalendrierJour, taille: 23 },
  { href: "/sessions/new", label: "Séances", icon: Barbell, taille: 27 },
  { href: "/progression", label: "Progrès", icon: CourbeCadre, taille: 23 },
  { href: "/settings", label: "Mon espace", icon: SlidersHorizontal, taille: 27 },
];
const EXPLORER = [
  { href: "/programme", label: "Mon programme", icon: CalendarRange },
  { href: "/exercises", label: "Les exercices", icon: BookOpen },
  { href: "/gyms", label: "Mes salles", icon: MapPin },
];
const RATTACHEMENTS: Record<string, string> = {
  "/exercises": "/settings",
  "/gyms": "/settings",
  "/profil": "/settings",
  "/historique": "/settings",
  "/programme": "/settings",
  "/bodyweight": "/settings",
  "/contraintes": "/settings",
  "/session": "/sessions/new",
};

function AttenteOnglet({ label }: { label: string }) {
  const { pending } = useLinkStatus();
  return <span className="nav-pending" data-pending={pending || undefined} role="status">
    {pending && <span className="sr-only">Ouverture de {label}…</span>}
  </span>;
}

export function BottomNav() {
  const chemin = usePathname();
  const { contexte } = useCoach();
  const enSeance = contexte?.ecran === "seance";
  const rattachement = Object.entries(RATTACHEMENTS).find(([prefixe]) =>
    chemin.startsWith(prefixe),
  )?.[1];
  const actif = (href: string) =>
    rattachement ? href === rattachement : chemin.startsWith(href);
  if (chemin === "/coach") return null;
  return (
    <nav
      aria-label="Navigation principale"
      className={`app-nav ${enSeance ? "is-live" : ""}`}
      style={{ height: "var(--barre-nav)", paddingBottom: "var(--marge-bas)" }}
    >
      <Link href="/dashboard" prefetch={false} className="sidebar-brand wordmark">
        <span className="brand-symbol">
          <Activity size={31} strokeWidth={1.9} aria-hidden />
        </span>
        sportperso
      </Link>
      <p className="sidebar-caption">TON ENTRAÎNEMENT</p>
      <div className="nav-items" style={{ height: "calc(var(--rangee-nav) - 12px)" }}>
        {ONGLETS.map(({ href, label, icon: Icone, taille }, i) => (
          <Fragment key={href}>
            {i === 2 && !enSeance && (
              <span className="coach-nav-space" aria-hidden />
            )}
            <Link
              href={href}
              // Préchargement partiel Next : quatre destinations fixes seulement.
              // Aucun plan de séance ni lien de liste n'est anticipé.
              prefetch={enSeance || chemin === href ? false : null}
              aria-current={actif(href) ? "page" : undefined}
              className="nav-item"
            >
              <Icone size={taille} strokeWidth={taille > 25 ? 1.35 : 1.55} style={{ "--taille": `${taille}px` } as CSSProperties} aria-hidden />
              <span>{label}</span>
              <span className="nav-active-dot" />
              <AttenteOnglet label={label} />
            </Link>
          </Fragment>
        ))}
      </div>
      <div className="sidebar-explore">
        <p className="sidebar-caption">EXPLORER</p>
        {EXPLORER.map(({ href, label, icon: Icone }) => (
          <Link
            key={href}
            href={href}
            prefetch={false}
            className="nav-item"
            aria-current={chemin.startsWith(href) ? "page" : undefined}
          >
            <Icone size={19} aria-hidden />
            <span>{label}</span>
            <ArrowUpRight size={13} className="ml-auto" aria-hidden />
          </Link>
        ))}
      </div>
    </nav>
  );
}
