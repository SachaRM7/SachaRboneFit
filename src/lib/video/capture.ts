export type Point = { x: number; y: number; visibility: number };
export type Frame = { t: number; p: Point[] };
export function aller(video: HTMLVideoElement, t: number) {
  if (Math.abs(video.currentTime - t) < 0.0001 && video.readyState >= 2)
    return Promise.resolve();
  return new Promise<void>((ok, fail) => {
    const clear = () => {
      clearTimeout(timer);
      video.removeEventListener("seeked", done);
      video.removeEventListener("error", bad);
    };
    const bad = () => {
      clear();
      fail(Error("Décodage interrompu. Essaie une vidéo H.264 plus courte."));
    };
    const done = () => {
      clear();
      ok();
    };
    const timer = setTimeout(bad, 8000);
    video.addEventListener("seeked", done);
    video.addEventListener("error", bad);
    video.currentTime = t;
  });
}
export async function analyser(
  video: HTMLVideoElement,
  onProgress: (v: number) => void,
  signal: AbortSignal,
) {
  if (
    !video.videoWidth ||
    !Number.isFinite(video.duration) ||
    video.duration > 120
  )
    throw Error("Choisis un extrait lisible de deux minutes au maximum.");
  const detector = await creerDetecteur();
  const frames: Frame[] = [];
  const surface = document.createElement("canvas");
  surface.width = video.videoWidth;
  surface.height = video.videoHeight;
  const ctx = surface.getContext("2d", { willReadFrequently: true })!;
  video.pause();
  try {
    for (let n = 0; n < Math.floor(video.duration * 10); n++) {
      signal.throwIfAborted();
      const t = n / 10;
      await aller(video, t);
      if (Math.abs(video.currentTime - t) > 0.05)
        throw Error("Lecture image par image indisponible sur cet appareil.");
      ctx.drawImage(video, 0, 0);
      const detection = detector.detectForVideo(surface, n * 100 + 1);
      const points =
        detection.landmarks.length === 1 ? detection.landmarks[0] : undefined;
      frames.push({
        t,
        p:
          points?.map(({ x, y, visibility }) => ({
            x: x * video.videoWidth,
            y: y * video.videoHeight,
            visibility,
          })) ?? [],
      });
      detection.close();
      onProgress((n + 1) / Math.floor(video.duration * 10));
    }
    return frames;
  } finally {
    detector.close();
    if (!signal.aborted) await aller(video, 0);
  }
}

export async function creerDetecteur() {
  const { FilesetResolver, PoseLandmarker } =
    await import("@mediapipe/tasks-vision");
  const wasm = await FilesetResolver.forVisionTasks("/pose/wasm");
  return PoseLandmarker.createFromOptions(wasm, {
    baseOptions: { modelAssetPath: "/pose/pose_lite.task", delegate: "CPU" },
    numPoses: 2,
    runningMode: "VIDEO",
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}
