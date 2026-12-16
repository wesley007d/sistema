import { notFound } from "next/navigation";
import { requireDb } from "@/lib/auth";
import { FolhaOS } from "@/components/FolhaOS";

export const dynamic = "force-dynamic";

export default async function ImprimirOSPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user, db } = await requireDb();
  const { id } = await params;
  const [os, company] = await Promise.all([
    db.serviceOrder.findUnique({
      where: { id },
      include: { partner: true, vehicle: true, items: true },
    }),
    db.company.findUnique({ where: { id: user.companyId } }),
  ]);
  if (!os) notFound();

  return (
    <>
      <FolhaOS os={os} company={company} />
      <p className="mt-6 text-center text-xs text-gray-500 print:hidden">
        Ctrl+P para imprimir ou salvar em PDF.
      </p>
    </>
  );
}
