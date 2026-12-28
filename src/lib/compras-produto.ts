import type { ScopedDb } from "@/lib/tenant-db";

export interface CompraProduto {
  id: string;
  data: Date;
  quantidade: number;
  custo: number;
  fornecedor: string | null;
}

/**
 * Compras de uma peça (mais nova primeiro): notas XML lançadas e entradas
 * manuais com custo. Nota cujo lançamento foi desfeito não conta.
 */
export async function comprasDoProduto(
  db: ScopedDb,
  productId: string,
  limite = 20,
): Promise<CompraProduto[]> {
  const movs = await db.stockMovement.findMany({
    where: {
      productId,
      OR: [
        { tipo: "ENTRADA", origem: { in: ["NFE_ENTRADA", "MANUAL"] } },
        { origem: "ESTORNO_NFE" },
      ],
    },
    orderBy: { createdAt: "desc" },
  });

  // do mais novo para o mais antigo: cada estorno anula a entrada anterior da mesma nota
  const estornos = new Map<string, number>();
  const compras: typeof movs = [];
  for (const m of movs) {
    const nota = m.origemId ?? "";
    if (m.origem === "ESTORNO_NFE") {
      estornos.set(nota, (estornos.get(nota) ?? 0) + 1);
      continue;
    }
    const pendentes = estornos.get(nota) ?? 0;
    if (m.origem === "NFE_ENTRADA" && pendentes > 0) {
      estornos.set(nota, pendentes - 1);
      continue;
    }
    if (m.quantidade > 0 && m.custoUnit > 0) compras.push(m);
  }

  const ultimas = compras.slice(0, limite);
  const idsNotas = ultimas.flatMap((m) =>
    m.origem === "NFE_ENTRADA" && m.origemId ? [m.origemId] : [],
  );
  const notas = idsNotas.length
    ? await db.xmlDocument.findMany({
        where: { id: { in: idsNotas } },
        select: { id: true, emitenteNome: true },
      })
    : [];
  const emitente = new Map(notas.map((n) => [n.id, n.emitenteNome]));

  return ultimas.map((m) => ({
    id: m.id,
    data: m.createdAt,
    quantidade: m.quantidade,
    custo: m.custoUnit,
    fornecedor: m.fornecedor ?? emitente.get(m.origemId ?? "") ?? null,
  }));
}

/** Nomes para sugerir no campo Fornecedor: cadastro + emitentes das notas. */
export async function nomesFornecedores(db: ScopedDb): Promise<string[]> {
  const [parceiros, notas] = await Promise.all([
    db.partner.findMany({
      where: { tipo: { in: ["FORNECEDOR", "AMBOS"] }, ativo: true },
      select: { nome: true },
    }),
    db.xmlDocument.findMany({
      where: { direcao: "ENTRADA", emitenteNome: { not: null } },
      select: { emitenteNome: true },
      distinct: ["emitenteNome"],
    }),
  ]);
  const nomes = new Set([
    ...parceiros.map((p) => p.nome),
    ...notas.map((n) => n.emitenteNome!),
  ]);
  return [...nomes].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
