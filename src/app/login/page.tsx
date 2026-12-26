"use client";
import { Activity } from "@/components/ui/icons";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const supabase = createClient();

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      return;
    }

    // Garantit l'existence de la ligne applicative users : l'inscription ne peut pas
    // toujours la creer (confirmation d'email activee). La route est idempotente.
    try {
      await fetch("/api/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
    } catch {
      // non bloquant : la connexion Supabase a reussi
    }

    toast.success("Connexion réussie");

    /*
     * UNE navigation, pas deux.
     *
     * `push` suivi de `refresh` demandait au serveur de rendre le tableau de
     * bord DEUX FOIS : la première pour la navigation, la seconde parce que
     * `refresh` invalide ce qui vient d'arriver et le redemande. Sur un écran
     * qui coûte plusieurs secondes, la connexion en payait donc deux.
     *
     * Le rafraîchissement n'apporte rien ici : `/dashboard` est rendu
     * dynamiquement à chaque requête, et cette navigation-là est la première —
     * il n'y a aucun cache antérieur à invalider. Le cas qui en aurait besoin,
     * la déconnexion, garde le sien.
     *
     * `replace` plutôt que `push` : revenir en arrière depuis le tableau de
     * bord ne doit pas ramener sur un formulaire de connexion déjà utilisé.
     */
    router.replace("/dashboard");
  };

  return (
    <div className="auth-page min-h-dvh bg-papier text-encre flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <h1 className="wordmark !text-[27px]" aria-label="Sport Perso">
            <span className="brand-symbol"><Activity size={40} strokeWidth={1.9} aria-hidden /></span>sportperso
          </h1>
          <p className="text-encre-3 mt-2">Connexion à ton compte</p>
        </div>

        <Card className="bg-carte border-filet">
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="ton@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="bg-papier-2 border-filet"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Mot de passe</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="bg-papier-2 border-filet"
                />
              </div>

              {error && (
                <p className="text-perte text-sm">{error}</p>
              )}

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={loading}
              >
                {loading ? "Connexion..." : "Se connecter"}
              </Button>
            </form>

            <p className="text-center text-encre-3 text-sm mt-4">
              <Link href="/mot-de-passe-oublie" className="text-encre hover:underline">
                Mot de passe oublié ?
              </Link>
            </p>

            <p className="text-center text-encre-3 text-sm mt-2">
              Pas de compte ?{" "}
              <Link href="/register" className="text-encre hover:underline">
                Créer un compte
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
