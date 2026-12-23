import { creerDetecteur, type Frame } from "./capture";
import type { Analyse } from "./mesures";
import { dessiner } from "./export";

export type Lecture = {
  count: number;
  deg: number | null;
  message: string;
  tempo: string;
  nouveau: boolean;
};
/** Un point en 3D, en mètres, centré sur le bassin (repère de MediaPipe). */
export type PointMonde = { x: number; y: number; z: number; visibility: number };
/** Ce que la caméra attend d'un suivi, quel que soit ce qu'il mesure. */
export interface SuiviCamera {
  couper(): void;
  ajouter(
    frame: Frame,
    w: number,
    h: number,
    monde: PointMonde[],
  ): {
    total: number;
    nouveau: boolean;
    indication: string;
    dernier: { flexion: number; extension: number } | null;
    observation?: { deg: number } | null;
    /** Tracé du compteur historique. */
    analyse?: Analyse;
    /** Tracé propre au suivi ; prioritaire sur `analyse`. */
    tracer?: (ctx: CanvasRenderingContext2D) => void;
  };
}
export function explication(e: unknown) {
  const name = e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Accès refusé. Dans les réglages du site dans Safari, autorise la caméra, puis réessaie.";
  if (name === "NotFoundError")
    return "Aucune caméra disponible sur cet appareil.";
  if (name === "NotReadableError" || name === "AbortError")
    return "Caméra occupée ou interrompue. Ferme les autres apps qui l’utilisent et réessaie.";
  return "Impossible de démarrer le suivi. Vérifie la connexion et les réglages de la caméra dans Safari.";
}
export async function ouvrirCamera(
  video: HTMLVideoElement,
  overlay: HTMLCanvasElement,
  objectif: "environment" | "user",
  suivi: SuiviCamera,
  signal: AbortSignal,
  lire: (v: Lecture) => void,
  incident: (texte: string) => void,
  pret: (miroir: boolean) => void,
) {
  if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
    incident("Ouvre Fit dans Safari en HTTPS pour accéder à la caméra.");
    return;
  }
  let stream: MediaStream | undefined;
  let modele: Awaited<ReturnType<typeof creerDetecteur>> | undefined;
  let handle = 0;
  let controle = 0;
  let demarrage = 0;
  let dernierTemps = -1;
  let derniereImage = performance.now();
  const natif = typeof video.requestVideoFrameCallback === "function";
  const surface = document.createElement("canvas");
  const ctx = surface.getContext("2d", { willReadFrequently: true });
  const traits = overlay.getContext("2d");
  const interrompre = () =>
    incident("Caméra interrompue. Reprends quand tu es prêt.");
  function liberer() {
    if (natif) video.cancelVideoFrameCallback(handle);
    else cancelAnimationFrame(handle);
    clearInterval(controle);
    clearTimeout(demarrage);
    stream?.getTracks().forEach((p) => {
      p.removeEventListener("ended", interrompre);
      p.stop();
    });
    if (video.srcObject === stream) {
      video.pause();
      video.srcObject = null;
      video.load();
    }
    modele?.close();
    modele = undefined;
    traits?.clearRect(0, 0, overlay.width, overlay.height);
    suivi.couper();
  }
  signal.addEventListener("abort", liberer, { once: true });
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: objectif },
        width: { ideal: 960 },
        height: { ideal: 720 },
        frameRate: { ideal: 24, max: 30 },
      },
    });
    if (signal.aborted) {
      stream.getTracks().forEach((p) => p.stop());
      return;
    }
    const piste = stream.getVideoTracks()[0]!;
    piste.addEventListener("ended", interrompre);
    // WebKit peut livrer le flux avant que le lecteur ne soit visible à la reprise.
    // Ne jamais laisser une piste active sur un lecteur bloqué au démarrage.
    demarrage = window.setTimeout(
      () => incident("Aucune image reçue. Vérifie la caméra et réessaie."),
      10000,
    );
    await new Promise<void>((ok) =>
      requestAnimationFrame(() => requestAnimationFrame(() => ok())),
    );
    if (signal.aborted) return;
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    try {
      await video.play();
    } catch {
      if (!signal.aborted)
        incident(
          "L’aperçu n’a pas démarré. Appuie sur Reprendre pour réessayer.",
        );
      return;
    }
    clearTimeout(demarrage);
    if (signal.aborted) return;
    demarrage = window.setTimeout(
      () =>
        incident("Chargement trop long. Vérifie ta connexion puis réessaie."),
      45000,
    );
    modele = await creerDetecteur();
    clearTimeout(demarrage);
    if (signal.aborted) {
      modele.close();
      return;
    }
    pret((piste.getSettings().facingMode ?? objectif) === "user");
    derniereImage = performance.now();
    controle = window.setInterval(() => {
      if (performance.now() - derniereImage > 3000) interrompre();
    }, 1000);
    function planifier() {
      if (signal.aborted) return;
      handle = natif
        ? video.requestVideoFrameCallback((_, meta) => traiter(meta.mediaTime))
        : requestAnimationFrame(() => traiter(video.currentTime));
    }
    function traiter(t: number) {
      if (signal.aborted || !modele || !ctx || !traits) return;
      try {
        if (
          video.readyState >= 2 &&
          video.videoWidth &&
          Number.isFinite(t) &&
          t - dernierTemps >= 0.075
        ) {
          dernierTemps = t;
          derniereImage = performance.now();
          const k = Math.min(
            1,
            640 / Math.max(video.videoWidth, video.videoHeight),
          );
          const w = Math.round(k * video.videoWidth),
            h = Math.round(k * video.videoHeight);
          if (surface.width !== w || surface.height !== h) {
            surface.width = overlay.width = w;
            surface.height = overlay.height = h;
          }
          ctx.drawImage(video, 0, 0, w, h);
          const pose = modele.detectForVideo(surface, Math.round(t * 1000) + 1);
          const nombre = pose.landmarks.length;
          const p =
            nombre === 1
              ? pose.landmarks[0]!.map((pt) => ({
                  x: pt.x * w,
                  y: pt.y * h,
                  visibility: pt.visibility,
                }))
              : [];
          const monde =
            nombre === 1
              ? (pose.worldLandmarks[0] ?? []).map(({ x, y, z, visibility }) => ({ x, y, z, visibility }))
              : [];
          pose.close();
          const a = suivi.ajouter({ t, p }, w, h, monde);
          traits.clearRect(0, 0, w, h);
          if (a.tracer) a.tracer(traits);
          else if (a.observation && a.analyse)
            dessiner(
              traits,
              a.analyse,
              t,
              {
                squelette: true,
                angle: false,
                trace: true,
                compteur: false,
                temps: false,
                tempo: false,
                repere: true,
              },
              a.analyse.frames.length - 1,
            );
          lire({
            count: a.total,
            deg: a.observation?.deg ?? null,
            nouveau: a.nouveau,
            message:
              nombre > 1 ? "Une seule personne dans le cadre" : a.indication,
            tempo: a.dernier
              ? (a.dernier.flexion + a.dernier.extension)
                  .toFixed(1)
                  .replace(".", ",") + " s"
              : "—",
          });
        }
        planifier();
      } catch {
        incident(
          "Suivi interrompu. Relance la caméra ou saisis ta série à la main.",
        );
      }
    }
    if (!ctx || !traits) {
      interrompre();
      return;
    }
    planifier();
  } catch (e) {
    if (!signal.aborted) incident(explication(e));
  }
}
