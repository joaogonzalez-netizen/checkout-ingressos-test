"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { LIMITS, SECTION_AREAS, SEAT_KIND_LABEL, parseRowsText, summarize, type SectionArea, type SectionInput, type SeatKind } from "@/lib/venue-map";
import { VenueMap } from "@/components/venue/VenueMap";
import { FitToWidth } from "@/components/venue/FitToWidth";
import { saveVenueMap } from "../actions";
import { PdfPanel, type ImportTotals } from "./PdfPanel";

type Draft = SectionInput & { key: string };

const LEVEL_SUGGESTIONS = ["Plateia", "Mezanino", "Balcão", "Camarotes", "Galeria"];
let seq = 0;
const newKey = () => `s${Date.now().toString(36)}${seq++}`;

const EXAMPLE = "# uma fileira por linha\nA: 1-21\nB: 1-7 | 8-21 ; pcd=20-21\nC: 2-34:2 ; dir=desc";

export function VenueEditor({ venueId, initial, hasAi }: { venueId: string; initial: SectionInput[]; hasAi: boolean }) {
  const [sections, setSections] = useState<Draft[]>(() => initial.map((s) => ({ ...s, key: newKey() })));
  const [active, setActive] = useState(0);
  const [pdfTotal, setPdfTotal] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(() => JSON.stringify(initial.map(strip)));
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const [gen, setGen] = useState({ from: "A", to: "N", spec: "1-20" });
  const [fitPreview, setFitPreview] = useState(true);

  const parsed = useMemo(() => sections.map((s) => parseRowsText(s.text)), [sections]);
  const all = useMemo(() => summarize(parsed.flatMap((p) => p.rows)), [parsed]);
  const issueCount = parsed.reduce((a, p) => a + p.issues.length, 0);
  const dirty = JSON.stringify(sections.map(strip)) !== saved;
  const cur = Math.min(active, sections.length - 1);
  const s = sections[cur];

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function patch(i: number, p: Partial<Draft>) {
    setMsg(null);
    setSections((cur) => cur.map((x, j) => (j === i ? { ...x, ...p } : x)));
  }
  function add() {
    setMsg(null);
    setSections((cur) => [...cur, { key: newKey(), name: `Setor ${cur.length + 1}`, level: cur.at(-1)?.level ?? "Plateia", area: "center", text: "" }]);
    setActive(sections.length);
  }
  function remove(i: number) {
    if (sections[i].text.trim() && !confirm(`Remover o setor "${sections[i].name}" e as fileiras dele?`)) return;
    setMsg(null);
    setSections((cur) => cur.filter((_, j) => j !== i));
    setActive(Math.max(0, i - 1));
  }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= sections.length) return;
    setSections((cur) => {
      const n = [...cur];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
    setActive(j);
  }
  function generate() {
    const a = gen.from.trim().toUpperCase().charCodeAt(0);
    const b = gen.to.trim().toUpperCase().charCodeAt(0);
    if (!(a >= 65 && b <= 90 && a <= b) || !gen.spec.trim()) return setMsg({ error: "Gerar fileiras: use letras de A a Z (de A até N) e os números, como 1-20." });
    const have = new Set(parseRowsText(s.text).rows.map((r) => r.label.toLowerCase()));
    const lines: string[] = [];
    for (let c = a; c <= b; c++) {
      const label = String.fromCharCode(c);
      if (!have.has(label.toLowerCase())) lines.push(`${label}: ${gen.spec.trim()}`);
    }
    patch(cur, { text: [s.text.trimEnd(), ...lines].filter(Boolean).join("\n") });
  }
  /** Aplica um mapa lido do PDF: substitui os setores e já preenche o "total que consta no PDF" quando a IA citou o total do setor. */
  function applyImport(imported: SectionInput[], totals: ImportTotals) {
    const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const drafts: Draft[] = imported.map((x) => ({ ...x, key: newKey() }));
    const expected: Record<string, string> = {};
    for (const d of drafts) {
      const t = totals.find((x) => norm(x.label) === norm(d.name));
      if (t) expected[d.key] = String(t.total);
    }
    setMsg(null);
    setSections(drafts);
    setPdfTotal(expected);
    setActive(0);
  }
  function save() {
    setMsg(null);
    start(async () => {
      const res = await saveVenueMap(venueId, JSON.stringify(sections.map(strip)));
      if (res.error) return setMsg({ error: res.error });
      setSaved(JSON.stringify(sections.map(strip)));
      setMsg({ ok: `Mapa salvo: ${res.total} poltronas, ${res.sellable} à venda.` });
    });
  }

  const preview = sections.map((x, i) => ({ id: x.key, name: x.name || `Setor ${i + 1}`, level: x.level.trim() || "Plateia", area: x.area, rows: parsed[i].rows }));
  const expected = s ? Number(pdfTotal[s.key]) : NaN;
  const sum = s ? summarize(parsed[cur].rows) : null;

  return (
    <div className="bo-venue-grid">
      <div className="bo-venue-main">
        <div className="bo-card">
          <div className="bo-page-head" style={{ marginBottom: 12 }}>
            <div>
              <h2 style={{ marginBottom: 2 }}>Mapa de poltronas</h2>
              <p className="muted" style={{ margin: 0 }}>
                {all.total} poltronas · {all.sellable} à venda
                {all.total - all.sellable > 0 ? ` · ${all.total - all.sellable} fora da venda` : ""}
              </p>
            </div>
            <button type="button" className="bo-btn bo-btn-primary" onClick={save} disabled={pending || issueCount > 0 || sections.length === 0 || !dirty}>
              {pending ? "Salvando…" : dirty ? "Salvar mapa" : "Salvo"}
            </button>
          </div>
          {msg?.ok && <p className="bo-success">{msg.ok}</p>}
          {msg?.error && (
            <p className="bo-error" role="alert">
              {msg.error}
            </p>
          )}
          {issueCount > 0 && <p className="bo-warn">Corrija as {issueCount} linha(s) com erro para poder salvar.</p>}

          <div className="bo-vtabs" role="tablist" aria-label="Setores">
            {sections.map((x, i) => (
              <button key={x.key} role="tab" type="button" aria-selected={i === cur} className={`bo-vtab${parsed[i].issues.length ? " has-issue" : ""}`} onClick={() => setActive(i)}>
                {x.name || `Setor ${i + 1}`}
                <span>{summarize(parsed[i].rows).total}</span>
              </button>
            ))}
            {sections.length < LIMITS.sectionsPerVenue && (
              <button type="button" className="bo-vtab bo-vtab-add" onClick={add}>
                + Setor
              </button>
            )}
          </div>

          {!s ? (
            <div className="bo-empty">
              Nenhum setor ainda. <button type="button" className="bo-link" onClick={add}>Criar o primeiro setor</button>
            </div>
          ) : (
            <div className="bo-vsection" role="tabpanel">
              <div className="bo-form-grid">
                <label className="bo-field">
                  <span>Nome do setor</span>
                  <input value={s.name} maxLength={60} onChange={(e) => patch(cur, { name: e.target.value })} placeholder="Ex.: Plateia A" />
                </label>
                <label className="bo-field">
                  <span>Andar</span>
                  <input value={s.level} maxLength={40} list="bo-levels" onChange={(e) => patch(cur, { level: e.target.value })} placeholder="Plateia, Mezanino…" />
                  <datalist id="bo-levels">
                    {LEVEL_SUGGESTIONS.map((l) => (
                      <option key={l} value={l} />
                    ))}
                  </datalist>
                </label>
                <label className="bo-field">
                  <span>Posição no mapa</span>
                  <select value={s.area} onChange={(e) => patch(cur, { area: e.target.value as SectionArea })}>
                    {SECTION_AREAS.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                  <span className="bo-hint">Setores do mesmo andar e da mesma posição ficam um abaixo do outro.</span>
                </label>
                <label className="bo-field">
                  <span>Total que consta no PDF (conferência)</span>
                  <input inputMode="numeric" value={pdfTotal[s.key] ?? ""} onChange={(e) => setPdfTotal({ ...pdfTotal, [s.key]: e.target.value.replace(/\D/g, "") })} placeholder="Ex.: 256" />
                  {sum && Number.isFinite(expected) && pdfTotal[s.key] ? (
                    sum.total === expected ? (
                      <span className="bo-hint" style={{ color: "var(--g-700)", fontWeight: 700 }}>✓ Confere: {sum.total} poltronas</span>
                    ) : (
                      <span className="bo-hint" style={{ color: "var(--danger)", fontWeight: 700 }}>
                        ✕ Difere: o mapa tem {sum.total}, o PDF diz {expected} ({sum.total > expected ? "+" : ""}
                        {sum.total - expected})
                      </span>
                    )
                  ) : (
                    <span className="bo-hint">Só para você conferir; não é salvo.</span>
                  )}
                </label>
              </div>

              <label className="bo-field" style={{ marginTop: 14 }}>
                <span>Fileiras do setor (uma por linha)</span>
                <textarea
                  className="bo-mono"
                  rows={Math.min(18, Math.max(8, s.text.split("\n").length + 1))}
                  value={s.text}
                  onChange={(e) => patch(cur, { text: e.target.value })}
                  placeholder={EXAMPLE}
                  spellCheck={false}
                  aria-describedby="bo-vhelp"
                />
              </label>
              {parsed[cur].issues.length > 0 && (
                <ul className="bo-vissues" role="alert">
                  {parsed[cur].issues.map((it, k) => (
                    <li key={k}>{it.line ? `Linha ${it.line}: ` : ""}{it.message}</li>
                  ))}
                </ul>
              )}
              <details className="bo-vhelp" id="bo-vhelp">
                <summary>Como escrever as fileiras</summary>
                <ul>
                  <li><code>A: 1-21</code> fileira A com as poltronas de 1 a 21.</li>
                  <li><code>B: 1-21, 23-29</code> pula o 22 (a numeração pode ter buracos).</li>
                  <li><code>C: 1-7 | 8-21</code> o <code>|</code> desenha um corredor no meio da fileira.</li>
                  <li><code>D: 1-33:2</code> de 2 em 2 (lado ímpar). Para o lado par: <code>2-34:2</code>.</li>
                  <li><code>E: 1-20 ; pcd=19-20 ; cortesia=6-10</code> marca poltronas especiais. Tipos: pcd, obeso, cortesia, cabine, bloqueada. Elas ficam fora da venda online.</li>
                  <li><code>F: 2-34:2 ; dir=desc</code> mostra os números decrescendo da esquerda para a direita (lado par de arcos).</li>
                  <li>Linhas começando com <code>#</code> são comentários.</li>
                </ul>
              </details>

              <div className="bo-vgen">
                <span className="bo-hint">Gerar várias fileiras iguais:</span>
                <label>
                  de <input value={gen.from} maxLength={1} onChange={(e) => setGen({ ...gen, from: e.target.value })} aria-label="Primeira fileira" />
                </label>
                <label>
                  até <input value={gen.to} maxLength={1} onChange={(e) => setGen({ ...gen, to: e.target.value })} aria-label="Última fileira" />
                </label>
                <label>
                  números <input className="wide" value={gen.spec} onChange={(e) => setGen({ ...gen, spec: e.target.value })} aria-label="Números de cada fileira" />
                </label>
                <button type="button" className="bo-btn bo-btn-sm" onClick={generate}>
                  Adicionar
                </button>
              </div>

              <div className="bo-actions" style={{ marginTop: 14 }}>
                <button type="button" className="bo-btn bo-btn-sm" onClick={() => move(cur, -1)} disabled={cur === 0}>
                  ← Mover setor
                </button>
                <button type="button" className="bo-btn bo-btn-sm" onClick={() => move(cur, 1)} disabled={cur === sections.length - 1}>
                  Mover setor →
                </button>
                <button type="button" className="bo-btn bo-btn-sm bo-btn-danger" onClick={() => remove(cur)}>
                  Remover setor
                </button>
                {sum && (
                  <span className="muted small">
                    {sum.total} poltronas
                    {(Object.keys(sum.byKind) as SeatKind[]).filter((k) => k !== "normal" && sum.byKind[k] > 0).map((k) => ` · ${sum.byKind[k]} ${SEAT_KIND_LABEL[k].toLowerCase()}`)}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="bo-card">
          <div className="bo-page-head" style={{ marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>Prévia (como o público vai ver)</h2>
            <button type="button" className="bo-btn bo-btn-sm" onClick={() => setFitPreview(!fitPreview)} aria-pressed={!fitPreview}>
              {fitPreview ? "Tamanho real" : "Ajustar à tela"}
            </button>
          </div>
          {fitPreview ? (
            <FitToWidth>
              <VenueMap sections={preview} />
            </FitToWidth>
          ) : (
            <div className="bo-vm-scroll">
              <VenueMap sections={preview} />
            </div>
          )}
        </div>
      </div>

      <PdfPanel hasAi={hasAi} hasContent={sections.some((x) => x.text.trim())} onApply={applyImport} />
    </div>
  );
}

function strip(d: SectionInput & { key?: string }): SectionInput {
  return { id: d.id, name: d.name, level: d.level, area: d.area, text: d.text };
}
