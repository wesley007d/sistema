import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { requireDb } from "@/lib/auth";
import { FolhaOS } from "@/components/FolhaOS";
import { siteBase, tokenOS } from "@/lib/link-os";
import { PapelOS } from "./PapelOS";

export const dynamic = "force-dynamic";

export default async function ImprimirOSPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const { user, db } = await requireDb();
  const { id } = await params;
  const { print } = await searchParams;
  const [os, company] = await Promise.all([
    db.serviceOrder.findUnique({
      where: { id },
      include: { partner: true, vehicle: true, items: true, financialEntries: true },
    }),
    db.company.findUnique({ where: { id: user.companyId } }),
  ]);
  if (!os) notFound();

  // mesma folha pelo link público (sem login), para abrir no Edge
  let linkEdge: string | null = null;
  const base = siteBase(await headers());
  try {
    linkEdge = `microsoft-edge:${base}/os/${tokenOS(user.companyId, id)}?print=1`;
  } catch {
    // segredo do link não configurado: fica só o botão Imprimir
  }

  return (
    <div className="py-4 print:py-0">
      <PapelOS autoPrint={print === "1"} linkEdge={linkEdge} />
      <div id="folha-os">
        <FolhaOS os={os} company={company} titulos={os.financialEntries} />
      </div>
    </div>
  );
}
