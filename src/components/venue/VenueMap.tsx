import "./venue-map.css";
import type { MapRow, SeatKind, SectionArea } from "@/lib/venue-map";
import { SEAT_KIND_LABEL } from "@/lib/venue-map";

export type MapSection = { id: string; name: string; level: string; area: SectionArea; rows: MapRow[] };

const AREA_COL: Record<SectionArea, string> = { left: "1", center: "2", right: "3", full: "1 / -1" };

/**
 * Mapa esquemático do local: andares (plateia, mezanino...) com o palco no alto, e os setores posicionados
 * à esquerda, no centro ou à direita. Não reproduz as curvas do teatro; mostra a ordem real das fileiras e poltronas.
 * Usado na prévia do editor de Locais e, depois, na página de vendas.
 */
export function VenueMap({ sections }: { sections: MapSection[] }) {
  const levels: string[] = [];
  for (const s of sections) if (!levels.includes(s.level)) levels.push(s.level);
  const used = new Set<SeatKind>();
  for (const s of sections) for (const r of s.rows) for (const g of r.groups) for (const seat of g) used.add(seat.kind);

  if (sections.length === 0 || sections.every((s) => s.rows.length === 0)) {
    return <div className="vm-empty">O mapa aparece aqui quando você cadastrar fileiras.</div>;
  }

  return (
    <div className="vm">
      {levels.map((level) => (
        <section key={level} className="vm-level" aria-label={level}>
          <h3 className="vm-level-title">{level}</h3>
          <div className="vm-stage">PALCO</div>
          <div className="vm-sections">
            {sections
              .filter((s) => s.level === level && s.rows.length > 0)
              .map((s) => {
                const total = s.rows.reduce((a, r) => a + r.total, 0);
                return (
                  <div key={s.id} className="vm-section" style={{ gridColumn: AREA_COL[s.area] }}>
                    <div className="vm-section-head">
                      <b>{s.name}</b>
                      <span>{total} poltronas</span>
                    </div>
                    <div className="vm-rows">
                      {s.rows.map((r) => (
                        <div key={r.label} className="vm-row">
                          <b className="vm-label">{r.label}</b>
                          <div className="vm-seats">
                            {r.groups.map((g, gi) => (
                              <div key={gi} className="vm-group">
                                {g.map((seat) => (
                                  <span
                                    key={seat.n}
                                    className={`vm-seat k-${seat.kind}`}
                                    title={`${s.name} · Fileira ${r.label} · Poltrona ${seat.n}${seat.kind === "normal" ? "" : ` · ${SEAT_KIND_LABEL[seat.kind]}`}`}
                                  >
                                    {seat.n}
                                  </span>
                                ))}
                              </div>
                            ))}
                          </div>
                          <b className="vm-label">{r.label}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      ))}
      <ul className="vm-legend" aria-label="Legenda">
        {(Object.keys(SEAT_KIND_LABEL) as SeatKind[])
          .filter((k) => used.has(k))
          .map((k) => (
            <li key={k}>
              <i className={`vm-seat k-${k}`} aria-hidden /> {SEAT_KIND_LABEL[k]}
            </li>
          ))}
      </ul>
    </div>
  );
}
