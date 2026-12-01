"use client";

import { useEffect, useState } from "react";
import { parseRowsText, summarize, type SectionInput } from "@/lib/venue-map";
import { extractVectorMap, type VectorResult } from "@/lib/venue-pdf";
import { fileImage, openPdf, pageImage, pageWords, parsePages, type LoadedPdf } from "@/lib/venue-pdf-client";

type AiResult = { sections: SectionInput[]; totals: { label: string; total: number }[]; notes: string[]; warnings: string[] };
type Found =
  | { kind: "vector"; page: number; result: VectorResult }
  | { kind: "image"; defaultPages: string; numPages: number };

export type ImportTotals = { label: string; total: number }[];

/**
 * Painel "PDF do teatro": abre o arquivo ao lado do editor e monta o mapa a partir dele.
 * PDF com texto (vetorial) é lido direto, sem IA e sem enviar nada. PDF em imagem vai para a IA, que só propõe: a pessoa confere.
 */
export function PdfPanel({
  hasAi,
  hasContent,
  onApply,
}: {
  hasAi: boolean;
  hasContent: boolean;
  onApply: (sections: SectionInput[], totals: ImportTotals) => void;
}) {
  const [ref, setRef] = useState<{ url: string; image: boolean; name: string } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [pages, setPages] = useState("");
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ai, setAi] = useState<AiResult | null>(null);
  const [applied, setApplied] = useState(false);

  useEffect(
    () => () => {
      if (ref) URL.revokeObjectURL(ref.url);
    },
    [ref],
  );

  async function onFile(f: File) {
    setError(null);
    setAi(null);
    setApplied(false);
    setFound(null);
    setPdf(null);
    setFile(f);
    const isImage = f.type.startsWith("image/");
    setRef({ url: URL.createObjectURL(f), image: isImage, name: f.name });
    if (isImage) return setFound({ kind: "image", defaultPages: "1", numPages: 1 });

    setBusy("Lendo o PDF…");
    try {
      const doc = await openPdf(f);
      setPdf(doc);
      let best: { page: number; result: VectorResult } | null = null;
      const light: number[] = [];
      for (let p = 1; p <= Math.min(doc.numPages, 30); p++) {
        const { words, chars } = await pageWords(doc, p);
        if (chars < 200) light.push(p);
        const result = extractVectorMap(words);
        if (result && (!best || result.seats > best.result.seats)) best = { page: p, result };
      }
      if (best) setFound({ kind: "vector", page: best.page, result: best.result });
      else {
        // Páginas de mapa quase não têm texto; as de regulamento/rider têm muito.
        const suggested = doc.numPages <= 4 ? Array.from({ length: doc.numPages }, (_, i) => i + 1) : light.slice(0, 4);
        setPages((suggested.length ? suggested : [1]).join(", "));
        setFound({ kind: "image", defaultPages: "", numPages: doc.numPages });
      }
    } catch {
      setError("Não consegui abrir este PDF. Confira se o arquivo não está protegido ou corrompido.");
    } finally {
      setBusy(null);
    }
  }

  async function readWithAi() {
    if (!file || found?.kind !== "image") return;
    setError(null);
    setAi(null);
    try {
      setBusy("Preparando as páginas…");
      const chosen = pdf ? parsePages(pages, pdf.numPages) : [1];
      if (chosen.length === 0) throw new Error("Informe as páginas do mapa, por exemplo 6 ou 6-7.");
      if (chosen.length > 4) throw new Error("Escolha no máximo 4 páginas por leitura.");
      const images = pdf ? await Promise.all(chosen.map((p) => pageImage(pdf, p))) : [await fileImage(file)];
      setBusy("A IA está lendo o mapa. Mapas grandes levam de 1 a 3 minutos…");
      const res = await fetch("/api/admin/venues/read-map", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ images, hint }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "A leitura falhou. Tente de novo.");
      setAi(body as AiResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : "A leitura falhou. Tente de novo.");
    } finally {
      setBusy(null);
    }
  }

  function apply(sections: SectionInput[], totals: ImportTotals) {
    if (hasContent && !confirm("Isto substitui os setores que você já montou neste mapa. Continuar?")) return;
    onApply(sections, totals);
    setApplied(true);
  }

  const aiSum = ai ? ai.sections.reduce((a, s) => a + summarize(parseRowsText(s.text).rows).total, 0) : 0;

  return (
    <aside className="bo-venue-ref bo-card" aria-label="PDF do teatro">
      <h2>PDF do teatro</h2>
      <p className="bo-hint" style={{ marginTop: -6 }}>
        Abra o PDF para montar o mapa a partir dele e conferir ao lado. O arquivo fica no seu computador: só as páginas escolhidas vão para a IA, e só se você pedir.
      </p>
      <input type="file" accept="application/pdf,image/*" aria-label="Abrir PDF ou imagem do mapa" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />

      {busy && (
        <p className="bo-hint" role="status" style={{ marginTop: 10 }}>
          ⏳ {busy}
        </p>
      )}
      {error && (
        <p className="bo-error" role="alert" style={{ marginTop: 10 }}>
          {error}
        </p>
      )}

      {found?.kind === "vector" && (
        <div className="bo-pdfresult" role="status">
          <b>✓ PDF com texto lido sem IA (página {found.page})</b>
          <p>
            {found.result.sections.length} setores · {found.result.rows} fileiras · <b>{found.result.seats} poltronas</b>
          </p>
          {found.result.warnings.map((w) => (
            <p key={w} className="bo-warn">
              {w}
            </p>
          ))}
          <p className="bo-hint">Os setores vêm como esquerda, central e direita. Renomeie, ajuste o andar e marque as poltronas especiais (PCD, cortesia…) depois de aplicar.</p>
          <button type="button" className="bo-btn bo-btn-primary" onClick={() => apply(found.result.sections, [])}>
            Usar este mapa no editor
          </button>
        </div>
      )}

      {found?.kind === "image" && !ai && (
        <div className="bo-pdfresult">
          <b>Este arquivo é imagem (sem texto dos números)</b>
          <p className="bo-hint">Para ler o mapa, a IA olha as páginas. Você confere o resultado antes de salvar.</p>
          {hasAi ? (
            <>
              {pdf && found.numPages > 1 && (
                <label className="bo-field">
                  <span>Páginas do mapa (de {found.numPages})</span>
                  <input value={pages} onChange={(e) => setPages(e.target.value)} placeholder="Ex.: 6-7" />
                  <span className="bo-hint">Pule as páginas de regulamento. No máximo 4 por leitura.</span>
                </label>
              )}
              <label className="bo-field">
                <span>Dica para a IA (opcional)</span>
                <input value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Ex.: o lado par fica à esquerda" maxLength={300} />
              </label>
              <button type="button" className="bo-btn bo-btn-primary" disabled={!!busy} onClick={() => void readWithAi()}>
                {busy ? "Lendo…" : "Ler o mapa com IA"}
              </button>
            </>
          ) : (
            <p className="bo-warn">
              A leitura por IA ainda não está ligada neste ambiente: falta a chave da API da Claude (<code>ANTHROPIC_API_KEY</code>). Enquanto isso, monte o mapa à mão com o PDF ao lado.
            </p>
          )}
        </div>
      )}

      {ai && (
        <div className="bo-pdfresult" role="status">
          <b>A IA leu {ai.sections.length} setores · {aiSum} poltronas</b>
          {ai.totals.length > 0 && (
            <p>
              Totais que o PDF cita: {ai.totals.map((t) => `${t.label} ${t.total}`).join(" · ")}
            </p>
          )}
          {ai.warnings.map((w) => (
            <p key={w} className="bo-warn">
              {w}
            </p>
          ))}
          {ai.notes.map((n) => (
            <p key={n} className="bo-hint">
              Obs. da IA: {n}
            </p>
          ))}
          <p className="bo-hint">
            <b>Confira antes de salvar.</b> A IA pode errar um número. O editor compara cada setor com os totais do PDF, e a prévia mostra o desenho.
          </p>
          <button type="button" className="bo-btn bo-btn-primary" onClick={() => apply(ai.sections, ai.totals)}>
            Usar este mapa no editor
          </button>
        </div>
      )}
      {applied && <p className="bo-success" style={{ marginTop: 10 }}>Mapa aplicado no editor. Confira, ajuste e clique em &quot;Salvar mapa&quot;.</p>}

      {ref && (
        <div className="bo-venue-ref-view">
          <div className="bo-actions" style={{ justifyContent: "space-between" }}>
            <span className="small muted">{ref.name}</span>
            <button
              type="button"
              className="bo-link"
              onClick={() => {
                setRef(null);
                setFile(null);
                setFound(null);
                setAi(null);
              }}
            >
              Fechar
            </button>
          </div>
          {ref.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ref.url} alt="Mapa de referência" />
          ) : (
            <object data={ref.url} type="application/pdf" aria-label="PDF de referência">
              <p className="bo-hint">
                Seu navegador não mostra PDF aqui. <a href={ref.url} target="_blank" rel="noreferrer">Abrir em nova aba</a>.
              </p>
            </object>
          )}
        </div>
      )}
    </aside>
  );
}
