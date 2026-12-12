import type { ScopedDb } from "@/lib/tenant-db";
import type { PixLoja } from "@/components/PixQrCode";

/** Dados do Pix da loja p/ o QR Code, ou null se a chave não foi cadastrada. */
export async function pixDaLoja(db: ScopedDb, companyId: string): Promise<PixLoja | null> {
  const c = await db.company.findUnique({
    where: { id: companyId },
    select: { chavePix: true, nomeFantasia: true, razaoSocial: true, municipio: true },
  });
  const chave = c?.chavePix?.trim();
  if (!c || !chave) return null;
  return {
    chave,
    nome: c.nomeFantasia || c.razaoSocial,
    cidade: c.municipio ?? "",
  };
}
