import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createVenue } from "../actions";
import { VenueInfoForm } from "../VenueInfoForm";

export const metadata = { title: "Novo local · Backoffice" };

export default async function NewVenuePage() {
  await requireAdmin();
  return (
    <>
      <div className="bo-page-head">
        <div>
          <Link href="/admin/venues" className="small">
            ← Locais
          </Link>
          <h1>Novo local</h1>
          <p className="muted">Cadastre o teatro primeiro; o mapa de poltronas vem em seguida, na próxima tela.</p>
        </div>
      </div>
      <div className="bo-card" style={{ maxWidth: 720 }}>
        <VenueInfoForm action={createVenue} submitLabel="Cadastrar e montar o mapa" />
      </div>
    </>
  );
}
