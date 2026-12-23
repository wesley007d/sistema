-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "vendedorId" TEXT;

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "mecanicoId" TEXT;

-- AlterTable
ALTER TABLE "ServiceOrder" ADD COLUMN     "mecanicoId" TEXT;

-- CreateTable
CREATE TABLE "Colaborador" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "codigo" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "funcao" TEXT NOT NULL DEFAULT 'VENDEDOR',
    "comissaoPecas" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "comissaoServicos" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "userId" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Colaborador_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Colaborador_companyId_idx" ON "Colaborador"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "Colaborador_companyId_codigo_key" ON "Colaborador"("companyId", "codigo");

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "Colaborador"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Colaborador" ADD CONSTRAINT "Colaborador_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Colaborador" ADD CONSTRAINT "Colaborador_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_mecanicoId_fkey" FOREIGN KEY ("mecanicoId") REFERENCES "Colaborador"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceOrder" ADD CONSTRAINT "ServiceOrder_mecanicoId_fkey" FOREIGN KEY ("mecanicoId") REFERENCES "Colaborador"("id") ON DELETE SET NULL ON UPDATE CASCADE;

