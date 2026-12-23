-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "jurosAtrasoMes" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "FinancialEntry" ADD COLUMN     "jurosAte" TIMESTAMP(3);

