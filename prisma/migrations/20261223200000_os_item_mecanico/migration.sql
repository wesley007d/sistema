-- AlterTable
ALTER TABLE "ServiceOrderItem" ADD COLUMN     "mecanicoId" TEXT;

-- AddForeignKey
ALTER TABLE "ServiceOrderItem" ADD CONSTRAINT "ServiceOrderItem_mecanicoId_fkey" FOREIGN KEY ("mecanicoId") REFERENCES "Colaborador"("id") ON DELETE SET NULL ON UPDATE CASCADE;
