// Leitura de mapa de poltronas em PDF VETORIAL (com texto): reconstrói setores e fileiras a partir da posição de cada número.
// Funciona no navegador e no servidor (só recebe palavras com coordenadas). PDFs que são imagem não têm texto: vão para a leitura por IA.

import type { SectionArea, SectionInput } from "./venue-map";

export type PdfWord = { str: string; x: number; y: number; w: number; h: number };

export type VectorResult = {
  sections: SectionInput[];
  seats: number;
  rows: number;
  warnings: string[];
};

const median = (a: number[]) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Um texto pode vir como "1 2 3" num único item: reparte em palavras com posição proporcional. */
export function splitWords(items: PdfWord[]): PdfWord[] {
  const out: PdfWord[] = [];
  for (const it of items) {
    const raw = it.str;
    if (!/\s/.test(raw.trim())) {
      if (raw.trim()) out.push({ ...it, str: raw.trim() });
      continue;
    }
    const len = Math.max(1, raw.length);
    for (const m of raw.matchAll(/\S+/g)) {
      const start = m.index ?? 0;
      out.push({ str: m[0], x: it.x + (it.w * start) / len, y: it.y, w: (it.w * m[0].length) / len, h: it.h });
    }
  }
  return out;
}

/** Números em ordem visual → "1-21, 23-29", "2-34:2" etc. Se estiver decrescendo, devolve crescente com dir=desc. */
export function compressNumbers(nums: number[]): { spec: string; dir: "asc" | "desc" } {
  let seq = nums;
  let dir: "asc" | "desc" = "asc";
  if (seq.length > 1 && seq.every((n, i) => i === 0 || n < seq[i - 1])) {
    seq = [...seq].reverse();
    dir = "desc";
  }
  const parts: string[] = [];
  let i = 0;
  while (i < seq.length) {
    let j = i;
    while (j + 1 < seq.length && seq[j + 1] === seq[j] + 1) j++;
    if (j > i) {
      parts.push(`${seq[i]}-${seq[j]}`);
      i = j + 1;
      continue;
    }
    let k = i;
    while (k + 1 < seq.length && seq[k + 1] === seq[k] + 2) k++;
    if (k > i + 1) {
      parts.push(`${seq[i]}-${seq[k]}:2`);
      i = k + 1;
      continue;
    }
    parts.push(String(seq[i]));
    i++;
  }
  return { spec: parts.join(", "), dir };
}

type Block = { nums: PdfWord[]; band: number; x0: number; x1: number; label?: string };

export function extractVectorMap(input: PdfWord[]): VectorResult | null {
  const words = splitWords(input);
  const nums = words.filter((w) => /^\d{1,3}$/.test(w.str) && Number(w.str) >= 1);
  if (nums.length < 30) return null;
  const letters = words.filter((w) => /^[A-Za-z]{1,2}$/.test(w.str));
  const warnings: string[] = [];

  const cy = (w: PdfWord) => w.y + w.h / 2;
  const cx = (w: PdfWord) => w.x + w.w / 2;
  const medH = median(nums.map((n) => n.h)) || 8;
  const tol = medH * 0.55;

  // 1) Faixas horizontais (uma fileira visual cada)
  const sorted = [...nums].sort((a, b) => cy(a) - cy(b));
  const bands: PdfWord[][] = [];
  for (const n of sorted) {
    const last = bands.at(-1);
    if (last && Math.abs(cy(n) - median(last.map(cy))) <= tol) last.push(n);
    else bands.push([n]);
  }
  for (const b of bands) b.sort((p, q) => cx(p) - cx(q));

  // 2) Passo das poltronas e corredores (espaço bem maior que o passo)
  const diffs: number[] = [];
  for (const b of bands) for (let i = 1; i < b.length; i++) diffs.push(cx(b[i]) - cx(b[i - 1]));
  const pitch = median(diffs.filter((d) => d > 0)) || 16;
  const gap = pitch * 2.2;

  const blocks: Block[] = [];
  bands.forEach((band, bi) => {
    let cur: PdfWord[] = [];
    const flush = () => {
      if (cur.length >= 2) blocks.push({ nums: cur, band: bi, x0: cur[0].x, x1: cur.at(-1)!.x + cur.at(-1)!.w });
      cur = [];
    };
    for (const n of band) {
      if (cur.length && cx(n) - cx(cur.at(-1)!) > gap) flush();
      cur.push(n);
    }
    flush();
  });
  if (blocks.length < 6) return null;

  // 3) Letra da fileira: a mais próxima do início (ou do fim) do bloco, na mesma linha
  for (const b of blocks) {
    const bandY = median(bands[b.band].map(cy));
    const near = letters.filter((l) => Math.abs(cy(l) - bandY) <= tol * 1.3);
    let best: { l: PdfWord; d: number } | null = null;
    for (const l of near) {
      const dl = b.x0 - (l.x + l.w); // à esquerda
      const dr = l.x - b.x1; // à direita
      const d = dl >= -2 && dl <= pitch * 1.8 ? dl : dr >= -2 && dr <= pitch * 1.8 ? dr : null;
      if (d !== null && (!best || d < best.d)) best = { l, d };
    }
    b.label = best?.l.str.toUpperCase();
  }

  // 4) Colunas = blocos que se sobrepõem na horizontal
  const order = [...blocks].sort((a, b) => a.x0 - b.x0);
  const cols: { x0: number; x1: number; blocks: Block[] }[] = [];
  for (const b of order) {
    const c = cols.at(-1);
    if (c && b.x0 <= c.x1 + pitch * 0.5) {
      c.blocks.push(b);
      c.x1 = Math.max(c.x1, b.x1);
    } else cols.push({ x0: b.x0, x1: b.x1, blocks: [b] });
  }

  const names = (n: number, i: number): { name: string; area: SectionArea } => {
    if (n === 1) return { name: "Plateia", area: "center" };
    if (n === 2) return i === 0 ? { name: "Setor esquerdo", area: "left" } : { name: "Setor direito", area: "right" };
    if (n === 3) return [{ name: "Setor esquerdo", area: "left" as const }, { name: "Setor central", area: "center" as const }, { name: "Setor direito", area: "right" as const }][i];
    return { name: `Setor ${i + 1}`, area: "center" };
  };

  let seats = 0;
  let rows = 0;
  let unlabeled = 0;
  const sections: SectionInput[] = cols.map((c, ci) => {
    const lines: string[] = [];
    const seen = new Map<string, number>();
    for (const b of [...c.blocks].sort((p, q) => p.band - q.band)) {
      if (!b.label) {
        unlabeled++;
        continue;
      }
      const { spec, dir } = compressNumbers(b.nums.map((n) => Number(n.str)));
      const count = (seen.get(b.label) ?? 0) + 1;
      seen.set(b.label, count);
      const label = count > 1 ? `${b.label}${count}` : b.label;
      if (count > 1) warnings.push(`Fileira ${b.label} aparece mais de uma vez no setor ${names(cols.length, ci).name}; a repetição foi chamada ${label}.`);
      lines.push(`${label}: ${spec}${dir === "desc" ? " ; dir=desc" : ""}`);
      seats += b.nums.length;
      rows++;
    }
    const meta = names(cols.length, ci);
    return { name: meta.name, level: "Plateia", area: meta.area, text: lines.join("\n") };
  });
  if (unlabeled) warnings.push(`${unlabeled} linha(s) de poltronas ficaram sem letra de fileira e foram ignoradas. Confira no PDF.`);
  if (rows < 4) return null;
  return { sections, seats, rows, warnings };
}
