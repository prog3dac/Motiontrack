/**
 * Immagini di sfondo. Nel meccanismo c'è solo una chiave («img1»), così la cronologia di annulla non le
 * copia a ogni modifica; nei file e nei progetti salvati la chiave si sostituisce con l'immagine.
 */
import type { MechDoc } from "../model/doc";

const images = new Map<string, string>();
const MAX = 1600; // pixel del lato lungo

function register(data: string): string {
  for (const [k, v] of images) if (v === data) return k;
  const key = `img${images.size + 1}`;
  images.set(key, data);
  return key;
}
export const imageData = (key: string) => images.get(key);

export function pack(doc: MechDoc): MechDoc {
  const g = doc.background, data = g && images.get(g.image);
  if (g && data) return { ...doc, background: { ...g, image: data } };
  const { background: _, ...rest } = doc;
  return rest;
}
/** una chiave senza la sua immagine non serve a nulla: lo sfondo si toglie */
export function unpack(doc: MechDoc): MechDoc {
  const g = doc.background;
  if (g?.image.startsWith("data:")) return { ...doc, background: { ...g, image: register(g.image) } };
  if (g && !images.has(g.image)) { const { background: _, ...rest } = doc; return rest; }
  return doc;
}

/** legge un file, lo riduce se è grande e ne restituisce chiave e proporzioni */
export async function loadImage(file: File): Promise<{ key: string; ratio: number }> {
  const b = await createImageBitmap(file), k = Math.min(1, MAX / Math.max(b.width, b.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(b, 0, 0, c.width, c.height);
  return { key: register(c.toDataURL("image/jpeg", 0.85)), ratio: c.height / c.width };
}
