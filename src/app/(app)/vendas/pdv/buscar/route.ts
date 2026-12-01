import { requireDbAnyPermission } from "@/lib/auth";
import { buscaPorPalavras } from "@/lib/busca";
import { semDesconto } from "@/lib/desconto";

export async function GET(req: Request) {
  const { db } = await requireDbAnyPermission(["vendas", "pdv"]);
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return Response.json([]);

  const [produtos, servicos] = await Promise.all([
    db.product.findMany({
      where: {
        ativo: true,
        ...buscaPorPalavras(q, ["nome", "sku", "codigoBarras", "marca"]),
      },
      orderBy: { nome: "asc" },
      take: 20,
      select: {
        id: true,
        sku: true,
        codigoBarras: true,
        nome: true,
        marca: true,
        precoVenda: true,
        estoque: true,
        unidade: true,
        localizacao: true,
        imagemUrl: true,
        ncm: true,
      },
    }),
    db.service.findMany({
      where: {
        ativo: true,
        ...buscaPorPalavras(q, ["nome", "codigo"]),
      },
      orderBy: { nome: "asc" },
      take: 10,
      select: { id: true, codigo: true, nome: true, preco: true },
    }),
  ]);

  return Response.json([
    ...produtos.map(({ ncm, ...p }) => ({
      kind: "produto" as const,
      ...p,
      semDesconto: semDesconto(ncm),
    })),
    ...servicos.map((s) => ({
      kind: "servico" as const,
      id: s.id,
      codigo: s.codigo,
      nome: s.nome,
      preco: s.preco,
    })),
  ]);
}
