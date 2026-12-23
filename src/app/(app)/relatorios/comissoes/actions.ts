"use server";

import { revalidatePath } from "next/cache";
import { requireDbPermission } from "@/lib/auth";
import {
  CATEGORIA_COMISSAO,
  calcularComissoes,
  intervaloDoMes,
  marcaComissao,
  mesOuAtual,
  nomeMes,
} from "@/lib/comissao";
import { hojeISO, inicioDoDia } from "@/lib/fuso";

/**
 * Lança a comissão do mês de um vendedor/mecânico no Contas a pagar
 * (categoria "Comissões" → no DRE entra em Pessoal). Não deixa lançar 2x.
 */
export async function lancarComissao(colaboradorId: string, mesParam: string) {
  const { user, db } = await requireDbPermission("financeiro");
  const mes = mesOuAtual(mesParam);
  const marca = marcaComissao(colaboradorId, mes);
  const ja = await db.financialEntry.findFirst({
    where: { tipo: "PAGAR", observacao: marca, status: { not: "CANCELADO" } },
    select: { id: true },
  });
  if (ja) throw new Error("A comissão deste mês já foi lançada no Contas a pagar.");

  const { de, ate } = intervaloDoMes(mes);
  const r = (await calcularComissoes(db, de, ate)).find((x) => x.colaborador.id === colaboradorId);
  if (!r || r.total <= 0) throw new Error("Não há comissão a pagar neste mês.");

  await db.financialEntry.create({
    data: {
      companyId: user.companyId,
      tipo: "PAGAR",
      status: "ABERTO",
      descricao: `Comissão ${nomeMes(mes)} — ${r.colaborador.nome} (cód. ${r.colaborador.codigo})`,
      categoria: CATEGORIA_COMISSAO,
      valor: r.total,
      vencimento: inicioDoDia(hojeISO()),
      observacao: marca,
    },
  });
  revalidatePath("/relatorios/comissoes");
  revalidatePath("/financeiro");
  revalidatePath("/financeiro/titulos");
}
