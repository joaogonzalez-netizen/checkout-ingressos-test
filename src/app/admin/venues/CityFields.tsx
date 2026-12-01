"use client";

import { useMemo, useState } from "react";
import { UFS, citiesOf } from "@/lib/localidades";

/** Estado primeiro, depois a cidade da lista oficial do IBGE (evita grafia errada). */
export function CityFields({ initialState = "", initialCity = "" }: { initialState?: string; initialCity?: string }) {
  const [uf, setUf] = useState(UFS.some((u) => u.sigla === initialState.toUpperCase()) ? initialState.toUpperCase() : "");
  const cities = useMemo(() => citiesOf(uf), [uf]);
  return (
    <>
      <label className="bo-field">
        <span>Estado</span>
        <select name="state" required defaultValue={UFS.some((u) => u.sigla === initialState.toUpperCase()) ? initialState.toUpperCase() : ""} onChange={(e) => setUf(e.target.value)}>
          <option value="">Escolha…</option>
          {UFS.map((u) => (
            <option key={u.sigla} value={u.sigla}>
              {u.nome}
            </option>
          ))}
        </select>
      </label>
      <label className="bo-field">
        <span>Cidade</span>
        <input
          name="city"
          required
          list="bo-venue-cities"
          defaultValue={initialCity}
          key={uf}
          disabled={!uf}
          autoComplete="off"
          placeholder={uf ? `Digite para buscar entre ${cities.length} cidades` : "Escolha o estado primeiro"}
        />
        <datalist id="bo-venue-cities">
          {cities.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
    </>
  );
}
