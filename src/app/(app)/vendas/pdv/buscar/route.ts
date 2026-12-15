import { requireDbAnyPermission } from "@/lib/auth";
import { buscaPorPalavras, relevancia } from "@/lib/busca";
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
      // traz mais que o necessário e ordena por relevância abaixo
      orderBy: { nome: "asc" },
      take: 200,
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
      take: 50,
      select: { id: true, codigo: true, nome: true, preco: true },
    }),
  ]);

  const porRelevancia = <T extends { nome: string }>(lista: T[], codigos: (x: T) => (string | null)[]) =>
    lista
      .map((x) => ({ x, n: relevancia(q, { nome: x.nome, codigos: codigos(x) }) }))
      .sort((a, b) => b.n - a.n || a.x.nome.localeCompare(b.x.nome, "pt-BR"))
      .map((r) => r.x);
  const produtosOrd = porRelevancia(produtos, (p) => [p.sku, p.codigoBarras]).slice(0, 20);
  const servicosOrd = porRelevancia(servicos, (s) => [s.codigo]).slice(0, 10);

  return Response.json([
    ...produtosOrd.map(({ ncm, ...p }) => ({
      kind: "produto" as const,
      ...p,
      semDesconto: semDesconto(ncm),
    })),
    ...servicosOrd.map((s) => ({
      kind: "servico" as const,
      id: s.id,
      codigo: s.codigo,
      nome: s.nome,
      preco: s.preco,
    })),
  ]);
}
