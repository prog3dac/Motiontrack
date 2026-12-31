/** Video dell'animazione: ogni fotogramma è un SVG disegnato su una tela, che il browser registra in tempo reale. */
const KINDS = ["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
export const videoKind = (): string | null => (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream ? null : KINDS.find((k) => MediaRecorder.isTypeSupported(k)) ?? null);
export const videoExt = (kind: string) => (kind.startsWith("video/mp4") ? "mp4" : "webm");

export interface Shoot { width: number; height: number; /** durata, s */ length: number; frame(t: number): string; progress(done: number): void; stop: AbortSignal }
/** registra `length` secondi. null se è stato annullato */
export async function record(kind: string, o: Shoot): Promise<Blob | null> {
  const canvas = document.createElement("canvas"); canvas.width = o.width; canvas.height = o.height;
  const g = canvas.getContext("2d")!;
  const draw = async (t: number) => {
    const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(o.frame(t))}`;
    await img.decode();
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, o.width, o.height); g.drawImage(img, 0, 0, o.width, o.height);
  };
  // il primo fotogramma prima di cominciare: scalda anche i caratteri
  await draw(0);
  const stream = canvas.captureStream(30), rec = new MediaRecorder(stream, { mimeType: kind, videoBitsPerSecond: 8e6 }), parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const ended = new Promise<void>((ok, no) => { rec.onstop = () => ok(); rec.onerror = () => no(new Error("la registrazione si è interrotta")); });
  rec.start();
  const from = performance.now();
  try {
    for (;;) {
      const t = (performance.now() - from) / 1000;
      if (t >= o.length || o.stop.aborted) break;
      await draw(t); o.progress(t / o.length);
      await new Promise((r) => setTimeout(r, Math.max(0, 33 - (performance.now() - from - t * 1000))));
    }
  } finally { if (rec.state !== "inactive") rec.stop(); }
  await ended;
  for (const t of stream.getTracks()) t.stop();
  return o.stop.aborted ? null : new Blob(parts, { type: kind.split(";")[0]! });
}
