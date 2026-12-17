/**
 * Regras do caixa da loja:
 *
 * - Entradas: tudo que entrou (vendas, OS, recebimentos e SUPRIMENTO, o troco
 *   posto no caixa)
 * - Saídas: tudo que saiu (despesas e SANGRIA, a retirada durante o dia)
 * - FECHAMENTO: dinheiro recolhido ao fechar o caixa. Não é sangria nem saída
 * - COMPRA de peças é investimento: entra só no saldo, e as vendas vão abatendo.
 *   Não é saída nem mexe na gaveta (o custo aparece no DRE quando a peça vende)
 * - Resultado: vendas/recebimentos − despesas. Sangria, suprimento e
 *   fechamento ficam de fora, do resultado e do saldo: o dinheiro só mudou de lugar, continua da loja
 * - TRANSFERENCIA: entre contas da própria loja
 */
export type ClasseMovimento =
  | "ENTRADA"
  | "SAIDA"
  | "COMPRA"
  | "SANGRIA"
  | "FECHAMENTO"
  | "SUPRIMENTO"
  | "TRANSFERENCIA";

export const FECHAMENTO_CAIXA = "Fechamento de caixa";
/** Como o fechamento era gravado até 17/12/2026 (categoria "Sangria"). */
const FECHAMENTO_ANTIGO = "Sangria de fechamento de caixa";

const ehFechamento = (descricao: string) =>
  descricao === FECHAMENTO_CAIXA || descricao === FECHAMENTO_ANTIGO;

interface Mov {
  tipo: string;
  valor: number;
  origem: string;
  categoria: string | null;
  descricao: string;
  cancelado?: boolean;
}

/** Campos que o `select` do Prisma precisa trazer para classificar. */
export const SELECT_MOVIMENTO = {
  tipo: true,
  valor: true,
  origem: true,
  categoria: true,
  descricao: true,
} as const;

/** Filtro do Prisma equivalente às classes SANGRIA, FECHAMENTO e SUPRIMENTO. */
const comeca = (palavra: string) => ({
  OR: [
    { categoria: { startsWith: palavra, mode: "insensitive" as const } },
    {
      OR: [{ categoria: null }, { categoria: "" }],
      descricao: { startsWith: palavra, mode: "insensitive" as const },
    },
  ],
});
export const FILTRO_FORA_DO_SALDO = {
  origem: "MANUAL",
  OR: [
    { tipo: "SAIDA", descricao: { in: [FECHAMENTO_CAIXA, FECHAMENTO_ANTIGO] } },
    { tipo: "SAIDA", ...comeca("sangria") },
    { tipo: "ENTRADA", ...comeca("suprimento") },
  ],
};

export function classeMovimento(m: Omit<Mov, "valor">): ClasseMovimento {
  if (m.origem === "TRANSFERENCIA") return "TRANSFERENCIA";
  if (m.origem === "MANUAL") {
    if (m.tipo === "SAIDA" && ehFechamento(m.descricao)) return "FECHAMENTO";
    // lançamentos antigos à mão: sem categoria, vale o começo da descrição
    const texto = (m.categoria?.trim() || m.descricao).trim();
    if (m.tipo === "SAIDA" && /^sangria/i.test(texto)) return "SANGRIA";
    if (m.tipo === "ENTRADA" && /^suprimento/i.test(texto)) return "SUPRIMENTO";
  }
  if (m.tipo === "ENTRADA") return "ENTRADA";
  return /compra|mercadoria|estoque|fornecedor|cmv/i.test(m.categoria ?? "")
    ? "COMPRA"
    : "SAIDA";
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Totais do período. `saldo` = quanto o saldo da conta mudou; `gaveta` = quanto
 * mudou o dinheiro que está no caixa, antes de recolher no fechamento.
 */
export function resumirMovimentos(movs: Mov[]) {
  let entradas = 0, saidas = 0, compras = 0, sangrias = 0, fechamentos = 0, suprimentos = 0, transferencias = 0;
  for (const m of movs) {
    if (m.cancelado) continue;
    switch (classeMovimento(m)) {
      case "ENTRADA": entradas += m.valor; break;
      case "SAIDA": saidas += m.valor; break;
      case "COMPRA": compras += m.valor; break;
      case "SANGRIA": sangrias += m.valor; break;
      case "FECHAMENTO": fechamentos += m.valor; break;
      case "SUPRIMENTO": suprimentos += m.valor; break;
      case "TRANSFERENCIA": transferencias += m.tipo === "ENTRADA" ? m.valor : -m.valor;
    }
  }
  const resultado = entradas - saidas;
  return {
    entradas: r2(entradas + suprimentos),
    saidas: r2(saidas + sangrias),
    despesas: r2(saidas),
    sangrias: r2(sangrias),
    /** recolhido nos fechamentos de caixa (fora das saídas) */
    fechamentos: r2(fechamentos),
    suprimentos: r2(suprimentos),
    resultado: r2(resultado),
    compras: r2(compras),
    transferencias: r2(transferencias),
    saldo: r2(resultado - compras + transferencias),
    gaveta: r2(resultado - sangrias + suprimentos + transferencias),
  };
}
