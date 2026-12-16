import { aller, type Point } from "./capture";
import { familles, type Analyse } from "./mesures";
export const couches = {
  squelette: "Squelette",
  angle: "Angle",
  trace: "Trajectoire",
  compteur: "Répétitions",
  temps: "Horodatage",
  tempo: "Tempo",
  repere: "Repère d’alignement",
};
export type Couches = Record<keyof typeof couches, boolean>;
export function dessiner(
  ctx: CanvasRenderingContext2D,
  a: Analyse,
  t: number,
  options: Couches,
  indexDirect?: number,
) {
  const width = ctx.canvas.width,
    height = ctx.canvas.height,
    k = width / a.width;
  ctx.save();
  ctx.scale(k, height / a.height);
  const index = indexDirect ?? Math.min(a.frames.length - 1, Math.round(t * 10)),
    sample = a.samples[index],
    points = a.frames[index]?.p;
  const scale = Math.max(1, a.width / 680);
  const line = (p: Point, q: Point, color: string) => {
    if (p.visibility < 0.6 || q.visibility < 0.6) return;
    ctx.lineWidth = 3 * scale;
    ctx.lineCap = "round";
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  };
  if (sample && points) {
    if (options.squelette) {
      for (const [u, v] of [
        [11, 12],
        [11, 13],
        [13, 15],
        [12, 14],
        [14, 16],
        [11, 23],
        [12, 24],
        [23, 24],
        [23, 25],
        [24, 26],
        [25, 27],
        [26, 28],
        [27, 31],
        [28, 32],
      ] as const)
        line(points[u]!, points[v]!, "#c9ff80");
      for (const i of familles[a.id].required) {
        const p = points[i + a.side]!;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4 * scale, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
      }
    }
    if (options.repere && a.id === 20) {
      ctx.setLineDash([6 * scale, 5 * scale]);
      line(points[11 + a.side]!, points[27 + a.side]!, "#ffe384");
      ctx.setLineDash([]);
    }
    if (options.trace)
      for (let n = index; n > Math.max(0, index - 12); n--) {
        const x = a.samples[n],
          y = a.samples[n - 1];
        if (!x || !y) break;
        line(x.point, y.point, "#50e0ff");
      }
  }
  const count = a.reps.filter((r) => r.end <= t).length;
  const r = a.reps[count - 1];
  const tags = [
    options.temps ? t.toFixed(1) + " s" : "",
    options.angle && sample
      ? familles[a.id].articulation + " " + sample.deg + "°"
      : "",
    options.compteur ? "Cycles " + count : "",
    options.tempo && r ? "↘ " + r.flexion + " s   ↗ " + r.extension + " s" : "",
  ].filter(Boolean);
  if (tags.length) {
    ctx.font =
      "bold " +
      Math.max(10, Math.min(16 * scale, a.width / 38)) +
      "px sans-serif";
    const text = tags.join("   ·   ");
    ctx.fillStyle = "rgba(13,31,26,.86)";
    ctx.fillRect(0, 0, a.width, 34 * scale);
    ctx.fillStyle = "#eeffce";
    ctx.fillText(text, 10 * scale, 22 * scale, a.width - 20 * scale);
  }
  ctx.restore();
}
export async function exporter(
  video: HTMLVideoElement,
  a: Analyse,
  options: Couches,
  progress: (x: number) => void,
  signal: AbortSignal,
) {
  const k = Math.min(1, 1280 / Math.max(a.width, a.height));
  const w = Math.floor((k * a.width) / 2) * 2,
    h = Math.floor((k * a.height) / 2) * 2;
  const config: VideoEncoderConfig = {
    codec: "avc1.42001f",
    width: w,
    height: h,
    bitrate: 4_000_000,
    framerate: 20,
    avc: { format: "avc" },
    hardwareAcceleration: "no-preference",
  };
  if (
    !window.VideoEncoder ||
    !window.VideoFrame ||
    !(await VideoEncoder.isConfigSupported(config)).supported
  )
    throw Error(
      "Encodage H.264 indisponible sur cet appareil. Utilise un navigateur avec WebCodecs H.264. La vidéo reste sur cet appareil.",
    );
  const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
  const target = new ArrayBufferTarget();
  const mux = new Muxer({
    target,
    video: { codec: "avc", width: w, height: h, frameRate: 20 },
    fastStart: "in-memory",
  });
  let failure: DOMException | undefined;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => mux.addVideoChunk(chunk, meta),
    error: (e) => {
      failure = e;
    },
  });
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  video.pause();
  try {
    encoder.configure(config);
    for (let n = 0; n < Math.floor(video.duration * 20); n++) {
      signal.throwIfAborted();
      if (failure) throw failure;
      const t = n / 20;
      await aller(video, t);
      ctx.drawImage(video, 0, 0, w, h);
      dessiner(ctx, a, t, options);
      const frame = new VideoFrame(canvas, {
        timestamp: n * 50000,
        duration: 50000,
      });
      try {
        encoder.encode(frame, { keyFrame: n % 40 === 0 });
      } finally {
        frame.close();
      }
      if (encoder.encodeQueueSize > 8) await encoder.flush();
      progress((n + 1) / Math.floor(video.duration * 20));
    }
    await encoder.flush();
    if (failure) throw failure;
    mux.finalize();
    return new Blob([target.buffer], { type: "video/mp4" });
  } finally {
    if (encoder.state !== "closed") encoder.close();
    if (!signal.aborted) await aller(video, 0);
  }
}
