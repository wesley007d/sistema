import type { ScopedTx } from "@/lib/tenant-db";

/**
 * Cobrança da OS no caixa. Não é uma Venda (a OS já conta no faturamento e já
 * baixou o estoque ao concluir): é só um título a receber ligado à OS.
 *
 * - na fila do caixa: título ABERTO/PARCIAL com `formaPagamento` vazio
 * - recebida: o caixa grava `formaPagamento` (se teve crediário, o saldo
 *   continua em aberto no Financeiro) ou o Financeiro deu baixa total
 */
export const OS_NA_FILA = {
  tipo: "RECEBER",
  serviceOrderId: { not: null },
  status: { in: ["ABERTO", "PARCIAL"] },
  formaPagamento: null,
};

/** Títulos de clientes devendo no crediário: de venda ou de OS. */
export const FILTRO_CREDIARIO = [
  { sale: { payments: { some: { forma: "CREDIARIO" } } } },
  { serviceOrderId: { not: null }, formaPagamento: { contains: "Crediário" } },
];

interface TituloOS {
  status: string;
  formaPagamento: string | null;
}

/** Cobrança que vale para a OS (ignora as canceladas) e se ainda está na fila. */
export function cobrancaDaOS<T extends TituloOS>(titulos: T[]) {
  const titulo = titulos.find((t) => t.status !== "CANCELADO") ?? null;
  return {
    titulo,
    naFila: !!titulo && titulo.status !== "PAGO" && !titulo.formaPagamento,
  };
}

/** Trava a OS na transação, p/ dois cliques ao mesmo tempo não cobrarem 2x. */
export async function travarOS(tx: ScopedTx, id: string) {
  return tx.serviceOrder.update({
    where: { id },
    data: { updatedAt: new Date() },
    include: { financialEntries: true },
  });
}
