// Mapa de poltronas de um Local (teatro): leitura do "mapa em texto", comum ao navegador (prévia ao vivo) e ao servidor (validação).
//
// Uma linha por fileira:   A: 1-7 | 8-21 ; pcd=20-21 ; dir=desc
//   - Números: "5", "1-21" ou "1-33:2" (de 2 em 2, para lado par ou ímpar). Vírgula separa partes: "1-21, 23-29" (aceita buracos).
//   - "|" marca um corredor no meio da fileira.
//   - Depois de ";" ficam as marcações: pcd, obeso, cortesia, cabine, bloqueada (com os mesmos números) e dir=asc|desc
//     (dir=desc mostra a fileira com os números decrescendo da esquerda para a direita).
//   - Linhas em branco e linhas começando com # são ignoradas.

export type SeatKind = "normal" | "pcd" | "obeso" | "cortesia" | "cabine" | "bloqueada";

export const SEAT_KIND_LABEL: Record<SeatKind, string> = {
  normal: "Normal (à venda)",
  pcd: "PCD / acessibilidade",
  obeso: "Obeso",
  cortesia: "Cortesia",
  cabine: "Cabine técnica",
  bloqueada: "Bloqueada",
};

const MARK_KEYS = ["pcd", "obeso", "cortesia", "cabine", "bloqueada"] as const satisfies readonly SeatKind[];

export type MapSeat = { n: number; kind: SeatKind };
export type MapRow = {
  label: string;
  /** Grupos de poltronas separados por corredor, já na ordem de exibição (esquerda → direita). */
  groups: MapSeat[][];
  dir: "asc" | "desc";
  total: number;
  /** Poltronas normais: as únicas que vão à venda online. */
  sellable: number;
};
export type ParseIssue = { line: number; message: string };

export const LIMITS = { label: 6, maxNumber: 999, seatsPerRow: 300, rowsPerSection: 120, sectionsPerVenue: 24, seatsPerVenue: 6000 } as const;

const NUM = /^\d+$/;
const RANGE = /^(\d+)-(\d+)(?::(\d+))?$/;

/** "1-7, 9, 11-21:2" → [1..7, 9, 11, 13, ...]. Sem corredores ("|"): quem chama separa antes. */
export function expandRanges(spec: string): { numbers: number[]; error?: string } {
  const numbers: number[] = [];
  const parts = spec.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return { numbers, error: "faltam os números" };
  for (const p of parts) {
    if (NUM.test(p)) {
      const n = Number(p);
      if (n < 1 || n > LIMITS.maxNumber) return { numbers, error: `número fora do limite (1 a ${LIMITS.maxNumber}): ${p}` };
      numbers.push(n);
      continue;
    }
    const m = RANGE.exec(p);
    if (!m) return { numbers, error: `não entendi "${p}" (use 5, 1-21 ou 1-33:2)` };
    const a = Number(m[1]);
    const b = Number(m[2]);
    const step = m[3] ? Number(m[3]) : 1;
    if (a < 1 || b > LIMITS.maxNumber) return { numbers, error: `número fora do limite (1 a ${LIMITS.maxNumber}): ${p}` };
    if (a > b) return { numbers, error: `"${p}": o primeiro número precisa ser menor que o segundo` };
    if (step < 1) return { numbers, error: `"${p}": o passo precisa ser 1 ou mais` };
    for (let n = a; n <= b; n += step) numbers.push(n);
    if (numbers.length > LIMITS.seatsPerRow) return { numbers, error: `fileira com mais de ${LIMITS.seatsPerRow} poltronas` };
  }
  return { numbers };
}

export function parseRowsText(text: string): { rows: MapRow[]; issues: ParseIssue[] } {
  const rows: MapRow[] = [];
  const issues: ParseIssue[] = [];
  const seenLabels = new Set<string>();
  const lines = text.split(/\r?\n/);

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const fail = (message: string) => issues.push({ line: lineNo, message });

    const colon = line.indexOf(":");
    if (colon < 1) return fail('use o formato "A: 1-21" (nome da fileira, dois-pontos e os números)');
    const label = line.slice(0, colon).trim();
    if (label.length > LIMITS.label || /[;|]/.test(label)) return fail(`nome da fileira inválido: "${label}" (até ${LIMITS.label} caracteres)`);
    if (seenLabels.has(label.toLowerCase())) return fail(`a fileira ${label} aparece duas vezes neste setor`);

    const [main, ...marks] = line.slice(colon + 1).split(";").map((s) => s.trim());
    // Grupos separados por corredor.
    const groupSpecs = main.split("|").map((g) => g.trim());
    const groups: number[][] = [];
    for (const g of groupSpecs) {
      const { numbers, error } = expandRanges(g);
      if (error) return fail(`fileira ${label}: ${error}`);
      groups.push(numbers);
    }
    const all = groups.flat();
    const dup = all.find((n, i) => all.indexOf(n) !== i);
    if (dup !== undefined) return fail(`fileira ${label}: o número ${dup} está repetido`);
    if (all.length > LIMITS.seatsPerRow) return fail(`fileira ${label}: mais de ${LIMITS.seatsPerRow} poltronas`);

    const kindOf = new Map<number, SeatKind>();
    let dir: "asc" | "desc" = "asc";
    for (const mark of marks) {
      if (!mark) continue;
      const eq = mark.indexOf("=");
      if (eq < 1) return fail(`fileira ${label}: marcação "${mark}" deve ser do tipo pcd=20-21`);
      const key = mark.slice(0, eq).trim().toLowerCase();
      const value = mark.slice(eq + 1).trim();
      if (key === "dir") {
        if (value !== "asc" && value !== "desc") return fail(`fileira ${label}: dir aceita asc ou desc`);
        dir = value;
        continue;
      }
      if (!(MARK_KEYS as readonly string[]).includes(key)) {
        return fail(`fileira ${label}: marcação desconhecida "${key}" (use ${MARK_KEYS.join(", ")} ou dir)`);
      }
      const { numbers, error } = expandRanges(value);
      if (error) return fail(`fileira ${label}, ${key}: ${error}`);
      for (const n of numbers) {
        if (!all.includes(n)) return fail(`fileira ${label}: a poltrona ${n} (${key}) não existe nesta fileira`);
        if (kindOf.has(n)) return fail(`fileira ${label}: a poltrona ${n} tem duas marcações (${kindOf.get(n)} e ${key})`);
        kindOf.set(n, key as SeatKind);
      }
    }

    seenLabels.add(label.toLowerCase());
    const shown = groups.map((g) => g.map((n) => ({ n, kind: kindOf.get(n) ?? ("normal" as SeatKind) })));
    const ordered = dir === "desc" ? shown.map((g) => [...g].reverse()).reverse() : shown;
    const flat = ordered.flat();
    rows.push({ label, groups: ordered, dir, total: flat.length, sellable: flat.filter((s) => s.kind === "normal").length });
  });

  if (rows.length > LIMITS.rowsPerSection) issues.push({ line: 0, message: `setor com mais de ${LIMITS.rowsPerSection} fileiras` });
  return { rows, issues };
}

export type Summary = { total: number; sellable: number; byKind: Record<SeatKind, number> };

export function summarize(rows: MapRow[]): Summary {
  const byKind: Record<SeatKind, number> = { normal: 0, pcd: 0, obeso: 0, cortesia: 0, cabine: 0, bloqueada: 0 };
  for (const r of rows) for (const g of r.groups) for (const s of g) byKind[s.kind] += 1;
  const total = Object.values(byKind).reduce((a, n) => a + n, 0);
  return { total, sellable: byKind.normal, byKind };
}

// --- Setores (posição no esquema) ---

export const SECTION_AREAS = [
  { value: "left", label: "Esquerda" },
  { value: "center", label: "Centro" },
  { value: "right", label: "Direita" },
  { value: "full", label: "Largura toda" },
] as const;
export type SectionArea = (typeof SECTION_AREAS)[number]["value"];
export function isSectionArea(v: string): v is SectionArea {
  return SECTION_AREAS.some((a) => a.value === v);
}

export type SectionInput = { id?: string; name: string; level: string; area: SectionArea; text: string };
