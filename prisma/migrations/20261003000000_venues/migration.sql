-- Locais (teatros) com mapa de poltronas reaproveitável pelos eventos.
-- CreateTable
CREATE TABLE "venues" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "city" TEXT,
    "state" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "venues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venue_sections" (
    "id" TEXT NOT NULL,
    "venue_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'Plateia',
    "area" TEXT NOT NULL DEFAULT 'center',
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "venue_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venue_rows" (
    "id" TEXT NOT NULL,
    "section_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "spec" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "venue_rows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "venues_slug_key" ON "venues"("slug");

-- CreateIndex
CREATE INDEX "venue_sections_venue_id_idx" ON "venue_sections"("venue_id");

-- CreateIndex
CREATE INDEX "venue_rows_section_id_idx" ON "venue_rows"("section_id");

-- AddForeignKey
ALTER TABLE "venue_sections" ADD CONSTRAINT "venue_sections_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venue_rows" ADD CONSTRAINT "venue_rows_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "venue_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Supabase: RLS ligado sem políticas bloqueia a API REST pública (o app conecta como dono das tabelas).
ALTER TABLE "venues" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "venue_sections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "venue_rows" ENABLE ROW LEVEL SECURITY;
