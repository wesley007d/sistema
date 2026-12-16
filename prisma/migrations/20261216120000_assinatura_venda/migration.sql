-- CreateTable
CREATE TABLE "AssinaturaVenda" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "imagem" TEXT NOT NULL,
    "assinadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssinaturaVenda_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AssinaturaVenda_saleId_key" ON "AssinaturaVenda"("saleId");

-- CreateIndex
CREATE INDEX "AssinaturaVenda_companyId_idx" ON "AssinaturaVenda"("companyId");

-- AddForeignKey
ALTER TABLE "AssinaturaVenda" ADD CONSTRAINT "AssinaturaVenda_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssinaturaVenda" ADD CONSTRAINT "AssinaturaVenda_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
