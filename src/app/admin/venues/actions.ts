"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { slugify } from "@/lib/slug";
import { canonicalCity } from "@/lib/localidades";
import { LIMITS, isSectionArea, parseRowsText, summarize, type SectionInput } from "@/lib/venue-map";

export type VenueFormState = { error?: string; saved?: boolean; values?: { name: string; state: string; city: string } };

const info = z.object({
  name: z.string().trim().min(2, "Informe o nome do local").max(80),
  state: z.string().trim().length(2, "Escolha o estado"),
  city: z.string().trim().min(2, "Escolha a cidade").max(80),
});

async function uniqueSlug(base: string, ignoreId?: string) {
  const root = slugify(base) || "local";
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? root : `${root}-${i + 1}`;
    const clash = await db.venue.findUnique({ where: { slug } });
    if (!clash || clash.id === ignoreId) return slug;
  }
  return `${root}-${Date.now()}`;
}

function readInfo(form: FormData) {
  const parsed = info.safeParse({ name: form.get("name"), state: String(form.get("state") ?? "").toUpperCase(), city: form.get("city") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" } as const;
  const city = canonicalCity(parsed.data.state, parsed.data.city);
  if (!city) return { error: `"${parsed.data.city}" não é um município de ${parsed.data.state}. Escolha a cidade na lista.` } as const;
  return { data: { name: parsed.data.name, state: parsed.data.state, city } } as const;
}

/** Valores digitados, devolvidos junto do erro para o formulário não apagar o que a pessoa escreveu. */
function typed(form: FormData) {
  return { name: String(form.get("name") ?? ""), state: String(form.get("state") ?? ""), city: String(form.get("city") ?? "") };
}

export async function createVenue(_prev: VenueFormState, form: FormData): Promise<VenueFormState> {
  const user = await requireAdmin();
  const r = readInfo(form);
  if ("error" in r) return { error: r.error, values: typed(form) };
  const venue = await db.venue.create({ data: { ...r.data, slug: await uniqueSlug(r.data.name) } });
  await audit(db, { entity: "venue", entityId: venue.id, action: "created", after: r.data, userId: user.id });
  revalidatePath("/admin/venues");
  redirect(`/admin/venues/${venue.id}?novo=1`);
}

export async function updateVenueInfo(venueId: string, _prev: VenueFormState, form: FormData): Promise<VenueFormState> {
  const user = await requireAdmin();
  const r = readInfo(form);
  if ("error" in r) return { error: r.error, values: typed(form) };
  await db.venue.update({ where: { id: venueId }, data: r.data });
  await audit(db, { entity: "venue", entityId: venueId, action: "updated", after: r.data, userId: user.id });
  revalidatePath(`/admin/venues/${venueId}`);
  return { saved: true };
}

/**
 * Salva o mapa inteiro do local (setores + fileiras). Valida com o mesmo leitor da prévia; qualquer erro de linha
 * bloqueia o salvamento, para nunca guardar um mapa pela metade.
 */
export async function saveVenueMap(venueId: string, payload: string): Promise<VenueFormState & { total?: number; sellable?: number }> {
  const user = await requireAdmin();
  let sections: SectionInput[];
  try {
    sections = JSON.parse(payload);
    if (!Array.isArray(sections)) throw new Error();
  } catch {
    return { error: "Não foi possível ler o mapa. Recarregue a página e tente de novo." };
  }
  if (sections.length > LIMITS.sectionsPerVenue) return { error: `No máximo ${LIMITS.sectionsPerVenue} setores por local.` };

  const clean: { name: string; level: string; area: string; rows: { label: string; spec: string }[] }[] = [];
  let total = 0;
  let sellable = 0;
  const names = new Set<string>();
  for (const [i, s] of sections.entries()) {
    const name = String(s.name ?? "").trim();
    const level = String(s.level ?? "").trim() || "Plateia";
    if (name.length < 1 || name.length > 60) return { error: `Setor ${i + 1}: informe o nome (até 60 caracteres).` };
    if (level.length > 40) return { error: `Setor "${name}": o andar tem no máximo 40 caracteres.` };
    if (!isSectionArea(String(s.area))) return { error: `Setor "${name}": posição inválida.` };
    if (names.has(name.toLowerCase())) return { error: `Há dois setores chamados "${name}".` };
    names.add(name.toLowerCase());

    const { rows, issues } = parseRowsText(String(s.text ?? ""));
    if (issues.length) return { error: `Setor "${name}", linha ${issues[0].line}: ${issues[0].message}` };
    const sum = summarize(rows);
    total += sum.total;
    sellable += sum.sellable;

    // Guarda o texto original de cada fileira (sem o nome), na mesma ordem em que foi escrito.
    const rawRows: { label: string; spec: string }[] = [];
    for (const line of String(s.text ?? "").split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const c = t.indexOf(":");
      rawRows.push({ label: t.slice(0, c).trim(), spec: t.slice(c + 1).trim() });
    }
    clean.push({ name, level, area: String(s.area), rows: rawRows });
  }
  if (total > LIMITS.seatsPerVenue) return { error: `Mapa com ${total} poltronas: o limite é ${LIMITS.seatsPerVenue}.` };

  await db.$transaction(async (tx) => {
    await tx.venueSection.deleteMany({ where: { venueId } });
    for (const [i, s] of clean.entries()) {
      await tx.venueSection.create({
        data: {
          venueId,
          name: s.name,
          level: s.level,
          area: s.area,
          position: i,
          rows: { create: s.rows.map((r, j) => ({ label: r.label, spec: r.spec, position: j })) },
        },
      });
    }
    await tx.venue.update({ where: { id: venueId }, data: { updatedAt: new Date() } });
  });
  await audit(db, { entity: "venue", entityId: venueId, action: "map_saved", after: { sections: clean.length, total, sellable }, userId: user.id });
  revalidatePath(`/admin/venues/${venueId}`);
  revalidatePath("/admin/venues");
  return { saved: true, total, sellable };
}

export async function setVenueArchived(venueId: string, archived: boolean) {
  const user = await requireAdmin();
  await db.venue.update({ where: { id: venueId }, data: { archivedAt: archived ? new Date() : null } });
  await audit(db, { entity: "venue", entityId: venueId, action: archived ? "archived" : "unarchived", userId: user.id });
  revalidatePath("/admin/venues");
  revalidatePath(`/admin/venues/${venueId}`);
}

export async function deleteVenue(venueId: string, _prev: VenueFormState, form: FormData): Promise<VenueFormState> {
  const user = await requireAdmin();
  const venue = await db.venue.findUnique({ where: { id: venueId } });
  if (!venue) return { error: "Local não encontrado." };
  if (String(form.get("confirmName") ?? "").trim() !== venue.name) return { error: `Digite exatamente "${venue.name}" para confirmar.` };
  await db.venue.delete({ where: { id: venueId } });
  await audit(db, { entity: "venue", entityId: venueId, action: "deleted", before: { name: venue.name, slug: venue.slug }, userId: user.id });
  revalidatePath("/admin/venues");
  redirect("/admin/venues?excluido=1");
}
