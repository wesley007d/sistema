import { notFound } from "next/navigation";
import { requireDb } from "@/lib/auth";
import { FolhaOS } from "@/components/FolhaOS";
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
      include: { partner: true, vehicle: true, items: true },
    }),
    db.company.findUnique({ where: { id: user.companyId } }),
  ]);
  if (!os) notFound();

  return (
    <div className="py-4 print:py-0">
      <PapelOS autoPrint={print === "1"} />
      <div id="folha-os">
        <FolhaOS os={os} company={company} />
      </div>
    </div>
  );
}
