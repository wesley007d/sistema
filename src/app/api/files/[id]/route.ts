import { prisma } from "@/lib/db";
import { MIME_IMAGEM_OK } from "@/lib/uploaded-file";

export const dynamic = "force-dynamic";

/**
 * Serve um arquivo (foto de produto, logo da empresa) guardado no banco.
 * Público/sem auth de propósito — igual ao comportamento antigo de servir
 * de /public/uploads/, o id é um cuid não-adivinhável.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const file = await prisma.uploadedFile.findUnique({
    where: { id },
    select: { mime: true, data: true },
  });
  if (!file) return new Response(null, { status: 404 });
  // Só serve imagem; qualquer outro tipo sai como download, nunca como página.
  // (A CSP do proxy, sem script sem nonce, vale para esta rota também.)
  const mime = MIME_IMAGEM_OK.has(file.mime) ? file.mime : "application/octet-stream";

  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
