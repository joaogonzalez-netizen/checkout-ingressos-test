// Abre PDFs no navegador (pdf.js): texto com posição (para o leitor vetorial) e páginas como imagem (para a IA).
// Só roda no cliente. O arquivo nunca sai do computador, exceto as imagens das páginas escolhidas, quando se usa a IA.

import type { PdfWord } from "./venue-pdf";

type PdfJs = typeof import("pdfjs-dist");
type PdfDoc = Awaited<ReturnType<PdfJs["getDocument"]>["promise"]>;

let lib: Promise<PdfJs> | null = null;
function pdfjs() {
  lib ??= import("pdfjs-dist").then((m) => {
    m.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    return m;
  });
  return lib;
}

export type LoadedPdf = { doc: PdfDoc; numPages: number };

export async function openPdf(file: File): Promise<LoadedPdf> {
  const m = await pdfjs();
  const doc = await m.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  return { doc, numPages: doc.numPages };
}

/** Palavras da página com posição (origem no canto superior esquerdo, em pontos). */
export async function pageWords(pdf: LoadedPdf, pageNo: number): Promise<{ words: PdfWord[]; chars: number }> {
  const page = await pdf.doc.getPage(pageNo);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const words: PdfWord[] = [];
  let chars = 0;
  for (const it of tc.items) {
    if (!("str" in it) || !it.str.trim()) continue;
    chars += it.str.length;
    words.push({ str: it.str, x: it.transform[4], y: vp.height - it.transform[5] - it.height, w: it.width, h: it.height });
  }
  return { words, chars };
}

/**
 * Página como JPEG, com o lado maior limitado a `maxSide` px. Reduz a qualidade se passar de `maxBytes`
 * (o limite de envio da Vercel é 4,5 MB por requisição).
 */
export async function pageImage(pdf: LoadedPdf, pageNo: number, maxSide = 3200, maxBytes = 1_300_000): Promise<string> {
  const page = await pdf.doc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 });
  let side = maxSide;
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = side / Math.max(base.width, base.height);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar a imagem da página.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const url = canvas.toDataURL("image/jpeg", attempt === 0 ? 0.88 : 0.78);
    if (url.length * 0.75 <= maxBytes || attempt === 3) return url;
    side = Math.round(side * 0.8);
  }
  throw new Error("Não foi possível gerar a imagem da página.");
}

/** "6-7, 9" → [6, 7, 9], dentro de 1..max. */
export function parsePages(spec: string, max: number): number[] {
  const out = new Set<number>();
  for (const part of spec.split(",").map((p) => p.trim()).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let n = Math.max(1, a); n <= Math.min(max, b); n++) out.add(n);
  }
  return [...out].sort((x, y) => x - y);
}

/** Foto/imagem do mapa (JPG, PNG, WebP) reduzida para envio à IA. */
export async function fileImage(file: File, maxSide = 3200, maxBytes = 1_300_000): Promise<string> {
  const bitmap = await createImageBitmap(file);
  let side = maxSide;
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar a imagem.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", attempt === 0 ? 0.88 : 0.78);
    if (url.length * 0.75 <= maxBytes || attempt === 3) return url;
    side = Math.round(side * 0.8);
  }
  throw new Error("Não foi possível preparar a imagem.");
}
