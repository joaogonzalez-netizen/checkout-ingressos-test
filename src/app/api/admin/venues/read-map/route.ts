import { NextResponse, type NextRequest } from "next/server";
import { authorizeAdminApi, badRequest } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { aiConfigured, readMapWithClaude } from "@/lib/venue-ai";

export const maxDuration = 300;

const MAX_IMAGES = 4;

/** Lê um mapa de poltronas em imagem com IA. Só devolve uma proposta: quem salva é o editor, depois da conferência. */
export async function POST(req: NextRequest) {
  const auth = await authorizeAdminApi();
  if ("error" in auth) return auth.error;
  if (!aiConfigured()) {
    return NextResponse.json({ error: "A leitura por IA ainda não foi configurada (falta a chave ANTHROPIC_API_KEY)." }, { status: 503 });
  }
  const body = (await req.json().catch(() => null)) as { images?: unknown; hint?: unknown } | null;
  const images = Array.isArray(body?.images) ? (body!.images as unknown[]).filter((i): i is string => typeof i === "string") : [];
  if (images.length === 0) return badRequest("Envie ao menos uma página do mapa.");
  if (images.length > MAX_IMAGES) return badRequest(`No máximo ${MAX_IMAGES} páginas por leitura.`);
  if (images.reduce((a, s) => a + s.length, 0) > 4_300_000) return badRequest("As imagens ficaram grandes demais. Escolha menos páginas.");

  try {
    const result = await readMapWithClaude(images, typeof body?.hint === "string" ? body.hint : undefined);
    await audit(db, { entity: "venue", entityId: "ai-read", action: "map_read_by_ai", after: { pages: images.length, sections: result.sections.length }, userId: auth.user.id });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Falha ao ler o mapa." }, { status: 502 });
  }
}
