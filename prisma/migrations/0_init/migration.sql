-- CreateTable
CREATE TABLE "usuarios" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "contrasenaHash" TEXT NOT NULL,
    "rol" TEXT NOT NULL DEFAULT 'usuario',
    "esDemo" BOOLEAN NOT NULL DEFAULT false,
    "tipoDemo" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "materas" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "especie" TEXT NOT NULL DEFAULT 'potus',
    "ubicacion" TEXT NOT NULL DEFAULT 'Sala',
    "codigo" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "umbralHumedad" DOUBLE PRECISION NOT NULL DEFAULT 40.0,
    "riegoAutomatico" BOOLEAN NOT NULL DEFAULT true,
    "segundosRiego" INTEGER NOT NULL DEFAULT 5,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "materas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mediciones" (
    "id" TEXT NOT NULL,
    "materaId" TEXT NOT NULL,
    "humedad" DOUBLE PRECISION NOT NULL,
    "ph" DOUBLE PRECISION NOT NULL,
    "lux" DOUBLE PRECISION NOT NULL,
    "tanque" DOUBLE PRECISION NOT NULL,
    "cara" TEXT NOT NULL DEFAULT 'feliz',
    "fueRiego" BOOLEAN NOT NULL DEFAULT false,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mediciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alertas" (
    "id" TEXT NOT NULL,
    "materaId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "detalle" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "vista" BOOLEAN NOT NULL DEFAULT false,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resueltaEn" TIMESTAMP(3),

    CONSTRAINT "alertas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_correo_key" ON "usuarios"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "materas_codigo_key" ON "materas"("codigo");

-- CreateIndex
CREATE INDEX "mediciones_materaId_creadoEn_idx" ON "mediciones"("materaId", "creadoEn");

-- CreateIndex
CREATE INDEX "alertas_materaId_activa_idx" ON "alertas"("materaId", "activa");

-- AddForeignKey
ALTER TABLE "materas" ADD CONSTRAINT "materas_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mediciones" ADD CONSTRAINT "mediciones_materaId_fkey" FOREIGN KEY ("materaId") REFERENCES "materas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_materaId_fkey" FOREIGN KEY ("materaId") REFERENCES "materas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

