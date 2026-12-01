import "server-only";
import { LIMITS, isSectionArea, parseRowsText, type SectionInput } from "./venue-map";

// Leitura de mapa de poltronas em IMAGEM pela API da Claude. O resultado nunca vai direto ao mapa: volta para o editor,
// onde a pessoa confere (totais citados no PDF x totais lidos) antes de salvar.

export type AiMapResult = {
  sections: SectionInput[];
  /** Totais que o próprio PDF cita ("309 assentos", "Plateia A: 256"), para conferência. */
  totals: { label: string; total: number }[];
  notes: string[];
  warnings: string[];
};

export function aiConfigured() {
  return !!process.env.ANTHROPIC_API_KEY;
}

const SYSTEM = `You read theater seating-map documents (PDF pages rendered as images) and convert them into structured JSON for a ticketing system. Accuracy matters more than speed: a wrong seat number sells the wrong seat.

Return ONLY one JSON object, no prose, no markdown fences, with this shape:
{
  "sections": [
    { "name": "Plateia A", "level": "Plateia", "area": "left", "rows": [ { "label": "A", "spec": "1-21", "marks": "pcd=20-21" } ] }
  ],
  "totals": [ { "label": "Plateia A", "total": 256 } ],
  "notes": [ "short remarks about anything uncertain" ]
}

Rules:
- One section per distinct block of seats (e.g. Plateia A/B/C, Camarote D, Mezanino, "lado par"/"lado ímpar" halves). "level" groups sections on the same floor (Plateia, Mezanino, Camarotes, Balcão). "area" is where the block sits as seen from the audience facing the stage: "left", "center", "right", or "full".
- "label" is the row letter/name exactly as printed. Keep rows in the order they appear from the stage backwards (front row first).
- "spec" lists the seat numbers of that row in the grammar: "5", "1-21", "1-21, 23-29" (use commas when a number is skipped), "1-33:2" (every second number, e.g. only odd or only even), and "|" to mark an aisle inside the row ("1-7 | 8-21").
- If the printed numbers DEcrease from left to right, write them in ascending order and add "dir=desc" inside "marks".
- "marks" (optional) is a semicolon-separated list using the same number grammar: pcd=… (wheelchair/accessibility icon), obeso=… (obese seats), cortesia=… (courtesy seats highlighted), cabine=… (technical booth), bloqueada=… (blocked/unavailable). Example: "pcd=20-21 ; cortesia=6-10".
- Never invent seats. If a row is hard to read, give your best reading and say so in "notes".
- If the document contains a table with the first and last seat of each row ("inicial/final"), treat it as authoritative for the numbers.
- "totals" must list every total the document states (e.g. "309 ASSENTOS", "Total 256", "capacidade 700"), with the label it refers to.
- Stage, exits, restrooms, legends and photos are not seats; ignore them.`;

type RawSection = { name?: unknown; level?: unknown; area?: unknown; rows?: unknown };

/** Aceita o JSON da IA (mesmo com texto em volta) e devolve o que o editor entende, sem confiar em nada. */
export function normalizeAiMap(text: string): AiMapResult {
  const warnings: string[] = [];
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("A IA não devolveu um mapa legível. Tente de novo ou use menos páginas.");
  let raw: { sections?: unknown; totals?: unknown; notes?: unknown };
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error("A resposta da IA veio incompleta. Tente de novo com menos páginas ou uma imagem mais nítida.");
  }
  const sections: SectionInput[] = [];
  for (const [i, s] of (Array.isArray(raw.sections) ? (raw.sections as RawSection[]) : []).slice(0, LIMITS.sectionsPerVenue).entries()) {
    const name = String(s.name ?? "").trim().slice(0, 60) || `Setor ${i + 1}`;
    const area = isSectionArea(String(s.area)) ? (String(s.area) as SectionInput["area"]) : "center";
    const lines: string[] = [];
    for (const r of (Array.isArray(s.rows) ? s.rows : []).slice(0, LIMITS.rowsPerSection) as { label?: unknown; spec?: unknown; marks?: unknown }[]) {
      const label = String(r.label ?? "").trim();
      const spec = String(r.spec ?? "").trim();
      if (!label || !spec) continue;
      const marks = String(r.marks ?? "").trim().replace(/^;\s*/, "");
      lines.push(`${label}: ${spec}${marks ? ` ; ${marks}` : ""}`);
    }
    const text2 = lines.join("\n");
    const { issues } = parseRowsText(text2);
    for (const it of issues) warnings.push(`${name}, linha ${it.line}: ${it.message}`);
    sections.push({ name, level: String(s.level ?? "").trim().slice(0, 40) || "Plateia", area, text: text2 });
  }
  if (sections.length === 0) throw new Error("A IA não encontrou poltronas neste arquivo. Confira se escolheu as páginas do mapa.");
  const totals = (Array.isArray(raw.totals) ? raw.totals : [])
    .map((t: { label?: unknown; total?: unknown }) => ({ label: String(t?.label ?? "").trim(), total: Number(t?.total) }))
    .filter((t) => t.label && Number.isFinite(t.total) && t.total > 0);
  const notes = (Array.isArray(raw.notes) ? raw.notes : []).map((n) => String(n)).filter(Boolean).slice(0, 12);
  return { sections, totals, notes, warnings };
}

export async function readMapWithClaude(images: string[], hint?: string): Promise<AiMapResult> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("A leitura por IA ainda não foi configurada (falta a chave ANTHROPIC_API_KEY).");
  const content: unknown[] = [];
  for (const dataUrl of images) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl);
    if (!m) throw new Error("Imagem inválida.");
    content.push({ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } });
  }
  content.push({
    type: "text",
    text: `Convert the seating map in the image${images.length > 1 ? "s" : ""} above into the JSON described in the system prompt.${hint ? ` Extra context from the user: ${hint.slice(0, 400)}` : ""}`,
  });

  const base = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "");
  const res = await fetch(`${base}/v1/messages`, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || "claude-opus-5-5", max_tokens: 32000, system: SYSTEM, messages: [{ role: "user", content }] }),
    signal: AbortSignal.timeout(280_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    if (res.status === 401) throw new Error("A chave da API da Claude foi recusada. Confira o valor de ANTHROPIC_API_KEY.");
    if (res.status === 429) throw new Error("Muitas leituras seguidas. Aguarde um minuto e tente de novo.");
    throw new Error(`A IA não respondeu (erro ${res.status}). ${detail.slice(0, 160)}`);
  }
  const body = (await res.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string };
  const text = (body.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
  if (body.stop_reason === "max_tokens") throw new Error("O mapa é grande demais para uma só leitura. Escolha menos páginas, ou leia um setor por vez.");
  return normalizeAiMap(text);
}
