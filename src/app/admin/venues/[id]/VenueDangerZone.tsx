"use client";

import { useActionState } from "react";
import { deleteVenue, setVenueArchived, type VenueFormState } from "../actions";

export function VenueDangerZone({ venueId, name, archived }: { venueId: string; name: string; archived: boolean }) {
  const [state, action, pending] = useActionState<VenueFormState, FormData>(deleteVenue.bind(null, venueId), {});
  return (
    <div className="bo-card bo-danger">
      <h2>Arquivar ou excluir</h2>
      <div className="bo-danger-row">
        <div>
          <h3>{archived ? "Reativar local" : "Arquivar local"}</h3>
          <p className="muted small" style={{ margin: 0 }}>
            {archived ? "Volta para a lista de locais ativos." : "Some da lista de ativos. O mapa fica guardado e dá para reativar."}
          </p>
        </div>
        <form action={setVenueArchived.bind(null, venueId, !archived)}>
          <button className="bo-btn">{archived ? "Reativar" : "Arquivar"}</button>
        </form>
      </div>
      <div className="bo-danger-row">
        <div>
          <h3>Excluir definitivamente</h3>
          <p className="muted small" style={{ margin: 0 }}>Apaga o local e o mapa. Para confirmar, digite o nome: <b>{name}</b></p>
        </div>
        <form action={action} className="bo-actions">
          <input className="bo-input" name="confirmName" autoComplete="off" placeholder={name} aria-label="Digite o nome do local para confirmar" />
          <button className="bo-btn bo-btn-danger" disabled={pending}>Excluir</button>
        </form>
      </div>
      {state.error && <p className="bo-error">{state.error}</p>}
    </div>
  );
}
