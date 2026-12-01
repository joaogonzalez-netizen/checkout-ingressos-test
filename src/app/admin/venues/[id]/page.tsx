import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import type { SectionInput } from "@/lib/venue-map";
import { isSectionArea } from "@/lib/venue-map";
import { aiConfigured } from "@/lib/venue-ai";
import { updateVenueInfo } from "../actions";
import { VenueInfoForm } from "../VenueInfoForm";
import { VenueEditor } from "./VenueEditor";
import { VenueDangerZone } from "./VenueDangerZone";

export default async function VenuePage({ params, searchParams }: PageProps<"/admin/venues/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const { novo } = await searchParams;
  const venue = await db.venue.findUnique({
    where: { id },
    include: { sections: { orderBy: { position: "asc" }, include: { rows: { orderBy: { position: "asc" } } } } },
  });
  if (!venue) notFound();

  const initial: SectionInput[] = venue.sections.map((s) => ({
    id: s.id,
    name: s.name,
    level: s.level,
    area: isSectionArea(s.area) ? s.area : "center",
    text: s.rows.map((r) => `${r.label}: ${r.spec}`).join("\n"),
  }));

  return (
    <>
      <div className="bo-page-head">
        <div>
          <Link href="/admin/venues" className="small">
            ← Locais
          </Link>
          <h1>
            {venue.name} {venue.archivedAt && <span className="bo-badge archived">Arquivado</span>}
          </h1>
          <p className="muted">{venue.city ? `${venue.city}/${venue.state}` : "Sem cidade"}</p>
        </div>
      </div>
      {novo && <p className="bo-success" style={{ marginBottom: 16 }}>Local cadastrado. Agora monte o mapa de poltronas abaixo.</p>}

      <VenueEditor venueId={venue.id} initial={initial} hasAi={aiConfigured()} />

      <details className="bo-card" style={{ marginTop: 16 }}>
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>Dados do local</summary>
        <div style={{ marginTop: 14, maxWidth: 720 }}>
          <VenueInfoForm
            action={updateVenueInfo.bind(null, venue.id)}
            initial={{ name: venue.name, state: venue.state ?? "", city: venue.city ?? "" }}
            submitLabel="Salvar dados"
          />
        </div>
      </details>

      <div style={{ marginTop: 16 }}>
        <VenueDangerZone venueId={venue.id} name={venue.name} archived={!!venue.archivedAt} />
      </div>
    </>
  );
}
