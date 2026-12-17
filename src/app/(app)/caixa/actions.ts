"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireDbPermission } from "@/lib/auth";
import { getDefaultCashAccount } from "@/lib/finance";
import { exigirCaixaAberto, getOpenCashSession, resumoSessaoCaixa } from "@/lib/caixa";
import { money, optStr, parseNumber, str } from "@/lib/format";
import { calcPagamento } from "@/lib/pagamento";
import { FORMA_LABEL, vencimentoDoTitulo } from "@/lib/crediario";
import { parseArrayJson, zMoeda } from "@/lib/parse-json";
import { OS_NA_FILA } from "@/lib/os-caixa";
import { SANGRIA_FECHAMENTO } from "@/lib/movimento-caixa";

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const pagamentoSchema = z.object({
  forma: z.enum(["DINHEIRO", "PIX", "DEBITO", "CREDITO", "CREDIARIO"]),
  valor: zMoeda,
});

/** Recebe no caixa uma OS que está na fila (estoque já baixou ao concluir). */
export async function receberOS(
  tituloId: string,
  totalNaTela: number,
  formData: FormData,
) {
  const { user, db } = await requireDbPermission("vendas");
  await exigirCaixaAberto(db);
  const pagos = parseArrayJson(
    str(formData.get("pagamentos")),
    pagamentoSchema,
    "pagamentos",
  ).filter((p) => p.valor > 0);
  if (pagos.length === 0) throw new Error("Informe a forma de pagamento.");
  const forma = [...new Set(pagos.map((p) => FORMA_LABEL[p.forma]))].join(", ");

  const osId = await db.$transaction(async (tx) => {
    // gravar a forma tira da fila; quem chegar depois (2º clique) não acha mais
    const r = await tx.financialEntry.updateMany({
      where: { ...OS_NA_FILA, id: tituloId },
      data: { formaPagamento: forma },
    });
    if (r.count === 0) throw new Error("Esta OS não está mais aguardando o caixa.");
    const titulo = await tx.financialEntry.findUniqueOrThrow({ where: { id: tituloId } });

    const total = r2(titulo.valor - titulo.valorPago);
    if (Math.abs(total - totalNaTela) > 0.009)
      throw new Error("O valor da OS mudou. Atualize a página e confira de novo.");
    const { pago, troco, recebidoAgora, crediario } = calcPagamento(total, pagos);
    if (pago + 0.001 < total)
      throw new Error(`Pagamento insuficiente: total ${money(total)}, informado ${money(pago)}.`);
    const recebido = r2(Math.min(recebidoAgora, total));
    const valorPago = r2(titulo.valorPago + recebido);
    const quitado = valorPago + 0.001 >= titulo.valor;
    const detalhe = `Recebida por ${user.nome}: ${pagos
      .map((p) => `${FORMA_LABEL[p.forma]} ${money(p.valor)}`)
      .join(" + ")}${troco > 0 ? ` (troco ${money(troco)})` : ""}`;

    await tx.financialEntry.update({
      where: { id: tituloId },
      data: {
        valorPago,
        status: quitado ? "PAGO" : valorPago > 0.001 ? "PARCIAL" : "ABERTO",
        pagoEm: quitado ? new Date() : null,
        vencimento: vencimentoDoTitulo(formData, crediario),
        observacao: titulo.observacao ? `${titulo.observacao}\n${detalhe}` : detalhe,
      },
    });

    if (recebido > 0.001) {
      const conta = await getDefaultCashAccount(user.companyId, tx);
      const settlement = await tx.settlement.create({
        data: {
          companyId: user.companyId,
          entryId: tituloId,
          accountId: conta.id,
          valor: recebido,
          formaPagamento: forma,
        },
      });
      await tx.cashTransaction.create({
        data: {
          companyId: user.companyId,
          accountId: conta.id,
          tipo: "ENTRADA",
          valor: recebido,
          categoria: "Ordem de serviço",
          descricao: titulo.descricao,
          origem: "BAIXA_TITULO",
          settlementId: settlement.id,
        },
      });
    }
    return titulo.serviceOrderId;
  });

  revalidatePath("/caixa");
  revalidatePath("/ordens-servico");
  revalidatePath(`/ordens-servico/${osId}`);
  revalidatePath("/financeiro");
  revalidatePath("/");
  redirect(`/caixa?recebida=${osId}`);
}

/** Abre o caixa com um fundo de troco (ex.: R$ 50). */
export async function abrirCaixa(formData: FormData) {
  const { user, db } = await requireDbPermission("vendas");
  const jaAberto = await getOpenCashSession(db);
  if (jaAberto) throw new Error("O caixa já está aberto.");

  const valorAbertura = r2(parseNumber(formData.get("valorAbertura")));
  if (valorAbertura < 0) throw new Error("Valor de abertura inválido.");

  const conta = await getDefaultCashAccount(user.companyId, db);

  await db.cashRegisterSession.create({
    data: {
      companyId: user.companyId,
      accountId: conta.id,
      operadorId: user.id,
      valorAbertura,
      observacaoAbertura: optStr(formData.get("observacao")),
    },
  });

  revalidatePath("/caixa");
}

/** Fecha o caixa: confere o valor contado contra o esperado e registra a diferença. */
export async function fecharCaixa(formData: FormData) {
  const { user, db } = await requireDbPermission("vendas");
  const session = await getOpenCashSession(db);
  if (!session) throw new Error("Não há caixa aberto.");

  const valorContado = r2(parseNumber(formData.get("valorContado")));
  const sangrarVendido = formData.get("sangrarVendido") === "on";

  const resumo = await resumoSessaoCaixa(db, session);
  const diferenca = r2(valorContado - resumo.esperado);
  const aRetirar = r2(resumo.esperado - session.valorAbertura);

  // mesma hora na sangria e no fechamento, senão ela pode cair fora do turno
  const agora = new Date();
  await db.$transaction(async (tx) => {
    if (sangrarVendido && aRetirar > 0.001) {
      await tx.cashTransaction.create({
        data: {
          companyId: user.companyId,
          accountId: session.accountId,
          data: agora,
          tipo: "SAIDA",
          valor: aRetirar,
          descricao: SANGRIA_FECHAMENTO,
          categoria: "Sangria",
          origem: "MANUAL",
        },
      });
    }
    await tx.cashRegisterSession.update({
      where: { id: session.id },
      data: {
        status: "FECHADO",
        valorContado,
        diferenca,
        fechadoEm: agora,
        observacaoFechamento: optStr(formData.get("observacao")),
      },
    });
  });

  revalidatePath("/caixa");
  revalidatePath("/financeiro/caixa");
  redirect(`/caixa/fechamento/${session.id}`);
}
