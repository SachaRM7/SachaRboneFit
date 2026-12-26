"use client";
import { useEffect } from "react";
import { ThemeProvider as NextThemes, useTheme } from "next-themes";

/** Sombre par défaut, comme la charte ; le choix clair ou système reste mémorisé. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemes attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <BarreDuNavigateur />
      {children}
    </NextThemes>
  );
}

/** La barre du système suit le thème de l'app, pas celui du téléphone. */
function BarreDuNavigateur() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    if (!resolvedTheme) return;
    const couleur = resolvedTheme === "dark" ? "#070B0E" : "#EFF4F7";
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", couleur));
  }, [resolvedTheme]);
  return null;
}
