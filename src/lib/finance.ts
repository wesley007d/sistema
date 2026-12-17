import type { ScopedTx } from "@/lib/tenant-db";
import { FILTRO_FORA_DO_SALDO } from "@/lib/movimento-caixa";

type Tx = ScopedTx;

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Conta de caixa padrao da empresa (cria "Caixa" na primeira vez) */
export async function getDefaultCashAccount(companyId: string, tx: Tx) {
  const existente = await tx.cashAccount.findFirst({
    where: { ativo: true },
    orderBy: { createdAt: "asc" },
  });
  if (existente) return existente;
  return tx.cashAccount.create({
    data: { companyId, nome: "Caixa", tipo: "CAIXA", saldoInicial: 0 },
  });
}

/**
 * Sangria e suprimento não mudam o saldo (o dinheiro continua da loja): devolve
 * o que somar ao total de entradas − saídas para desfazer o efeito deles.
 */
export async function sangriasForaDoSaldo(
  tx: Tx,
  where: { accountId?: string; data?: { lt: Date } },
) {
  const agg = await tx.cashTransaction.groupBy({
    by: ["tipo"],
    where: { ...where, cancelado: false, ...FILTRO_FORA_DO_SALDO },
    _sum: { valor: true },
  });
  const soma = (tipo: string) => agg.find((a) => a.tipo === tipo)?._sum.valor ?? 0;
  return soma("SAIDA") - soma("ENTRADA");
}

/** Saldo atual de uma conta = saldo inicial + entradas - saidas */
export async function accountBalance(accountId: string, tx: Tx) {
  const acc = await tx.cashAccount.findUniqueOrThrow({ where: { id: accountId } });
  const agg = await tx.cashTransaction.groupBy({
    by: ["tipo"],
    where: { accountId, cancelado: false },
    _sum: { valor: true },
  });
  const entrada = agg.find((a) => a.tipo === "ENTRADA")?._sum.valor ?? 0;
  const saida = agg.find((a) => a.tipo === "SAIDA")?._sum.valor ?? 0;
  return r2(
    acc.saldoInicial + entrada - saida + (await sangriasForaDoSaldo(tx, { accountId })),
  );
}

/** Saldo de uma conta ate (exclusive) uma data */
export async function accountBalanceUntil(
  accountId: string,
  until: Date,
  tx: Tx,
) {
  const acc = await tx.cashAccount.findUniqueOrThrow({ where: { id: accountId } });
  const agg = await tx.cashTransaction.groupBy({
    by: ["tipo"],
    where: { accountId, data: { lt: until }, cancelado: false },
    _sum: { valor: true },
  });
  const entrada = agg.find((a) => a.tipo === "ENTRADA")?._sum.valor ?? 0;
  const saida = agg.find((a) => a.tipo === "SAIDA")?._sum.valor ?? 0;
  return r2(
    acc.saldoInicial +
      entrada -
      saida +
      (await sangriasForaDoSaldo(tx, { accountId, data: { lt: until } })),
  );
}

/** Recalcula status/valorPago de um titulo a partir das suas baixas */
export async function recomputeEntryStatus(tx: Tx, entryId: string) {
  const entry = await tx.financialEntry.findUniqueOrThrow({
    where: { id: entryId },
    include: { settlements: true },
  });
  if (entry.status === "CANCELADO") return;
  const pago = r2(entry.settlements.reduce((s, x) => s + x.valor, 0));
  let status: string;
  if (pago <= 0.001) status = "ABERTO";
  else if (pago + 0.001 >= entry.valor) status = "PAGO";
  else status = "PARCIAL";
  await tx.financialEntry.update({
    where: { id: entryId },
    data: {
      valorPago: pago,
      status,
      pagoEm: status === "PAGO" ? new Date() : null,
    },
  });
}

/**
 * Compra de peça lançada à mão (sem XML): registra como paga pelo caixa
 * padrão, igual ao "Já paguei" do XML, para o valor investido aparecer no
 * financeiro junto com as notas.
 */
export async function lancarCompraManual(
  tx: Tx,
  companyId: string,
  descricao: string,
  valor: number,
) {
  valor = r2(valor);
  if (!(valor > 0)) return;
  const conta = await getDefaultCashAccount(companyId, tx);
  const agora = new Date();
  const entry = await tx.financialEntry.create({
    data: {
      companyId,
      tipo: "PAGAR",
      status: "PAGO",
      descricao,
      categoria: "Compras",
      valor,
      valorPago: valor,
      vencimento: agora,
      pagoEm: agora,
    },
  });
  const settlement = await tx.settlement.create({
    data: { companyId, entryId: entry.id, accountId: conta.id, valor, data: agora },
  });
  await tx.cashTransaction.create({
    data: {
      companyId,
      accountId: conta.id,
      data: agora,
      tipo: "SAIDA",
      valor,
      categoria: "Compras",
      descricao: `Baixa: ${descricao}`,
      origem: "BAIXA_TITULO",
      settlementId: settlement.id,
    },
  });
}
