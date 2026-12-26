import { SelecteurPratique } from "@/components/SelecteurPratique";
import { profilStreet } from "@/services/street";
import { EnTeteSecondaire } from "@/components/layout/EnTeteSecondaire";
import { Camera } from "@/components/ui/icons";
import { Street } from "./Street";
import "./street.css";

export async function EspaceStreet({ userId, seances = false }: { userId: string; seances?: boolean }) {
  const { view } = await profilStreet(userId);
  return (
    <section className="mx-auto max-w-[42rem]">
      <div className="mb-4 px-5">
        {seances ? (
          <header className="mb-4 space-y-1 pt-5">
            <p className="eyebrow">Ton entraînement</p>
            <h1 className="font-heading text-3xl font-semibold tracking-tight">Séances</h1>
          </header>
        ) : <EnTeteSecondaire titre="Street Workout" vers="/programme" />}
        <SelecteurPratique pratique="street" origine={seances ? undefined : "programme-street"} />
      </div>
      <div className="street">
        <a className="action gap-2" href="/programme/video"><Camera aria-hidden size={20} /> Caméra en direct</a>
        <Street view={view} />
      </div>
    </section>
  );
}
