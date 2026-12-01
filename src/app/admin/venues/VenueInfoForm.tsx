"use client";

import { useActionState } from "react";
import { CityFields } from "./CityFields";
import type { VenueFormState } from "./actions";

type Props = {
  action: (prev: VenueFormState, form: FormData) => Promise<VenueFormState>;
  initial?: { name: string; state: string; city: string };
  submitLabel: string;
};

export function VenueInfoForm({ action, initial, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="bo-form">
      <div className="bo-form-grid">
        <label className="bo-field span-2">
          <span>Nome do local</span>
          <input name="name" required maxLength={80} defaultValue={state.values?.name ?? initial?.name ?? ""} placeholder="Ex.: Teatro Marista Maringá" />
        </label>
        {/* A chave refaz os campos com os valores devolvidos pelo servidor: o formulário é limpo depois de cada envio. */}
        <CityFields
          key={state.values ? `${state.values.state}|${state.values.city}` : "inicial"}
          initialState={state.values?.state ?? initial?.state}
          initialCity={state.values?.city ?? initial?.city}
        />
      </div>
      {state.error && (
        <p className="bo-error" role="alert">
          {state.error}
        </p>
      )}
      {state.saved && <p className="bo-success">Dados salvos.</p>}
      <div className="bo-actions">
        <button className="bo-btn bo-btn-primary" disabled={pending}>
          {pending ? "Salvando…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
