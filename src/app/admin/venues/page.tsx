import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { parseRowsText, summarize } from "@/lib/venue-map";

export const metadata = { title: "Locais · Backoffice" };

export default async function VenuesPage({ searchParams }: PageProps<"/admin/venues">) {
  await requireAdmin();
  const sp = await searchParams;
  const query = typeof sp.q === "string" ? sp.q.trim() : "";
  const archived = sp.aba === "arquivados";
  const [activeCount, archivedCount, venues] = await Promise.all([
    db.venue.count({ where: { archivedAt: null } }),
    db.venue.count({ where: { archivedAt: { not: null } } }),
    db.venue.findMany({
      where: {
        archivedAt: archived ? { not: null } : null,
        ...(query ? { OR: [{ name: { contains: query, mode: "insensitive" } }, { city: { contains: query, mode: "insensitive" } }] } : {}),
      },
      orderBy: { name: "asc" },
      include: { sections: { include: { rows: true } } },
    }),
  ]);

  return (
    <>
      <div className="bo-page-head">
        <div>
          <h1>Locais</h1>
          <p className="muted">Teatros com mapa de poltronas, cadastrados uma vez e usados em vários eventos.</p>
        </div>
        <Link href="/admin/venues/new" className="bo-btn bo-btn-primary">
          + Novo local
        </Link>
      </div>
      {sp.excluido && <p className="bo-success" style={{ marginBottom: 16 }}>Local excluído.</p>}

      <nav className="bo-tabs" aria-label="Situação dos locais">
        <Link href="/admin/venues" aria-current={!archived ? "page" : undefined}>
          Ativos <span>{activeCount}</span>
        </Link>
        <Link href="/admin/venues?aba=arquivados" aria-current={archived ? "page" : undefined}>
          Arquivados <span>{archivedCount}</span>
        </Link>
      </nav>

      <div className="bo-card">
        <form className="bo-actions" style={{ marginBottom: 14 }} role="search">
          {archived && <input type="hidden" name="aba" value="arquivados" />}
          <input className="bo-input" style={{ flex: 1, minWidth: 220 }} name="q" placeholder="Buscar por nome ou cidade" defaultValue={query} aria-label="Buscar locais" />
          <button className="bo-btn">Buscar</button>
        </form>
        {venues.length === 0 ? (
          <div className="bo-empty">
            {query ? "Nenhum local encontrado." : archived ? "Nenhum local arquivado." : <>Nenhum local ainda. <Link href="/admin/venues/new">Cadastrar o primeiro</Link>.</>}
          </div>
        ) : (
          <div className="bo-table-wrap">
            <table className="bo-table">
              <thead>
                <tr>
                  <th>Local</th>
                  <th>Cidade</th>
                  <th>Setores</th>
                  <th>Poltronas</th>
                  <th>À venda</th>
                </tr>
              </thead>
              <tbody>
                {venues.map((v) => {
                  const sum = v.sections.reduce(
                    (acc, s) => {
                      const r = summarize(parseRowsText(s.rows.map((x) => `${x.label}: ${x.spec}`).join("\n")).rows);
                      return { total: acc.total + r.total, sellable: acc.sellable + r.sellable };
                    },
                    { total: 0, sellable: 0 },
                  );
                  return (
                    <tr key={v.id}>
                      <td>
                        <Link href={`/admin/venues/${v.id}`}>
                          <b>{v.name}</b>
                        </Link>
                      </td>
                      <td>{v.city ? `${v.city}/${v.state}` : <span className="muted">—</span>}</td>
                      <td>{v.sections.length || <span className="muted">—</span>}</td>
                      <td>{sum.total || <span className="muted">sem mapa</span>}</td>
                      <td>{sum.total ? sum.sellable : <span className="muted">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
