"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRound, Activity } from "@/components/ui/icons";

export function AppTopbar() {
  const chemin = usePathname();
  const live =
    /^\/sessions\/new\/[^/]+$/.test(chemin) ||
    chemin === "/session/calibration";
  // Ces écrans portent leur propre barre : fermer ou revenir, et leur réglage.
  if (live || chemin === "/coach" || chemin === "/session/daily-state") return null;
  return (
    <header className="app-topbar">
      <Link
        href="/dashboard"
        prefetch={false}
        className="wordmark"
        aria-label="Sport Perso — accueil"
      >
        <span className="brand-symbol">
          <Activity size={31} strokeWidth={1.9} aria-hidden />
        </span>
        sportperso
        <span className="version-tag">02</span>
      </Link>
      <Link className="profile-shortcut rond" href="/profil" prefetch={false} aria-label="Mon profil">
        <UserRound size={22} strokeWidth={1.6} aria-hidden />
        <i aria-hidden />
      </Link>
    </header>
  );
}
