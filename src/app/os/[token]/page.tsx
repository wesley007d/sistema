import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { FolhaOS } from "@/components/FolhaOS";
import { idDoTokenOS, tokenOSConfere } from "@/lib/link-os";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ordem de Serviço",
  robots: { index: false, follow: false },
};

/**
 * Página pública que o cliente abre pelo link do WhatsApp: a OS igual à
 * impressão, sem login. Só abre com o token assinado daquela OS.
 */
export default async function OSPublicaPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const id = idDoTokenOS(token);
  if (!id) notFound();

  const os = await prisma.serviceOrder.findUnique({
    where: { id },
    include: { partner: true, vehicle: true, items: true, company: true },
  });
  if (!os || !tokenOSConfere(token, os.companyId, os.id)) notFound();

  const { company, ...resto } = os;
  return (
    <div className="min-h-screen bg-white">
      <FolhaOS os={resto} company={company} />
      <p className="py-6 text-center text-xs text-gray-500 print:hidden">
        Para guardar, use a opção Imprimir / Salvar como PDF do navegador.
      </p>
    </div>
  );
}
