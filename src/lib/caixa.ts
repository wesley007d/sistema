import type { ScopedDb } from "@/lib/tenant-db";
import { getDefaultCashAccount } from "@/lib/finance";
import {
  resumirMovimentos,
  SANGRIA_FECHAMENTO,
  SELECT_MOVIMENTO,
} from "@/lib/movimento-caixa";

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Sessão de caixa aberta no momento (ou null). */
export async function getOpenCashSession(db: ScopedDb) {
  return db.cashRegisterSession.findFirst({
    where: { status: "ABERTO" },
    include: { operador: true, account: true },
    orderBy: { abertoEm: "desc" },
  });
}

/** Venda só com caixa aberto: o dinheiro tem que cair num turno de caixa. */
export async function exigirCaixaAberto(db: ScopedDb) {
  const sessao = await getOpenCashSession(db);
  if (!sessao)
    throw new Error("O caixa está fechado. Abra o caixa (menu Caixa) antes de vender.");
  return sessao;
}

export interface CaixaResumo {
  abertura: number;
  /** tudo que entrou: vendas, OS, recebimentos e troco posto no caixa */
  entradas: number;
  despesas: number;
  /** retiradas feitas durante o turno (sem a do fechamento) */
  sangrias: number;
  /** retirada feita ao fechar o caixa */
  sangriaFechamento: number;
  transferencias: number;
  /** vendas e recebimentos − despesas: o que o turno deu */
  resultado: number;
  /** o que devia ter na gaveta na hora de contar (antes da sangria final) */
  esperado: number;
}

/** Resumo do turno: resultado separado das retiradas e do troco. */
export async function resumoSessaoCaixa(
  db: ScopedDb,
  session: {
    accountId: string;
    valorAbertura: number;
    abertoEm: Date;
    fechadoEm: Date | null;
  },
): Promise<CaixaResumo> {
  const ate = session.fechadoEm ?? new Date();
  const movs = await db.cashTransaction.findMany({
    where: {
      accountId: session.accountId,
      data: { gte: session.abertoEm, lte: ate },
      cancelado: false,
    },
    select: SELECT_MOVIMENTO,
  });
  const t = resumirMovimentos(movs);
  const sangriaFechamento = r2(
    movs
      .filter((m) => m.origem === "MANUAL" && m.descricao === SANGRIA_FECHAMENTO)
      .reduce((s, m) => s + m.valor, 0),
  );
  return {
    abertura: r2(session.valorAbertura),
    entradas: t.entradas,
    despesas: t.despesas,
    sangrias: r2(t.sangrias - sangriaFechamento),
    sangriaFechamento,
    transferencias: t.transferencias,
    resultado: t.resultado,
    esperado: r2(session.valorAbertura + t.gaveta + sangriaFechamento),
  };
}

export { getDefaultCashAccount };
