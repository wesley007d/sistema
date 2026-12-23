"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, requireDbAnyPermission, requireDbPermission } from "@/lib/auth";
import { cobrancaDaOS, travarOS } from "@/lib/os-caixa";
import type { ScopedTx } from "@/lib/tenant-db";
import { nextSeq } from "@/lib/seq";
import { lerMecanicoOS } from "@/lib/comissao";
import { optStr, parseNumber, str } from "@/lib/format";
import { parseArrayJson, zIdOpc, zMoeda, zQtd } from "@/lib/parse-json";

type Tx = ScopedTx;

const itemRowSchema = z.object({
  tipo: z.enum(["PECA", "SERVICO"]),
  productId: zIdOpc,
  serviceId: zIdOpc,
  descricao: z.string().max(300),
  quantidade: zQtd,
  precoUnit: zMoeda,
  desconto: zMoeda.optional(),
  /** mecânico que fez o serviço (vazio = o mecânico da OS) */
  mecanicoId: zIdOpc,
});

function round(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const FLUXO: Record<string, string[]> = {
  ORCAMENTO: ["APROVADA", "CANCELADA"],
  APROVADA: ["EM_EXECUCAO", "CANCELADA"],
  EM_EXECUCAO: ["CONCLUIDA", "CANCELADA"],
  CONCLUIDA: ["ENTREGUE", "CANCELADA"],
  ENTREGUE: ["CANCELADA"], // só ADMIN (conferido em setOSStatus)
  CANCELADA: ["ORCAMENTO"],
};

/** Baixa as peças da OS no estoque (uma única vez) */
async function baixarPecasOS(tx: Tx, companyId: string, osId: string) {
  const os = await tx.serviceOrder.findUniqueOrThrow({
    where: { id: osId },
    include: { items: true },
  });
  if (os.pecasBaixadas) return;
  for (const it of os.items) {
    if (it.tipo !== "PECA" || !it.productId) continue;
    const p = await tx.product.findUnique({ where: { id: it.productId } });
    if (!p) continue;
    const saldo = p.estoque - it.quantidade;
    await tx.product.update({ where: { id: p.id }, data: { estoque: saldo } });
    await tx.stockMovement.create({
      data: {
        companyId,
        productId: p.id,
        tipo: "SAIDA",
        quantidade: it.quantidade,
        custoUnit: p.precoCusto,
        saldoApos: saldo,
        origem: "OS",
        origemId: os.id,
        observacao: `OS nº ${os.numero}`,
      },
    });
  }
  await tx.serviceOrder.update({
    where: { id: osId },
    data: { pecasBaixadas: true },
  });
}

/**
 * OS já concluída (peças baixadas) e editada: acerta no estoque só a diferença
 * entre as peças de antes e as de agora.
 */
async function ajustarPecasOS(
  tx: Tx,
  companyId: string,
  os: { id: string; numero: number },
  antes: { tipo: string; productId: string | null; quantidade: number }[],
  depois: { tipo: string; productId: string | null; quantidade: number }[],
) {
  const saiu = new Map<string, number>(); // produto → quanto falta sair (+) ou voltar (−)
  const somar = (itens: typeof antes, sinal: number) => {
    for (const it of itens) {
      if (it.tipo !== "PECA" || !it.productId) continue;
      saiu.set(it.productId, (saiu.get(it.productId) ?? 0) + sinal * it.quantidade);
    }
  };
  somar(antes, -1);
  somar(depois, 1);
  for (const [productId, bruto] of [...saiu].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const dif = Math.round(bruto * 1000) / 1000;
    if (dif === 0) continue;
    const existe = await tx.product.findUnique({ where: { id: productId } });
    if (!existe) continue;
    const p = await tx.product.update({
      where: { id: productId },
      data: { estoque: { decrement: dif } },
    });
    await tx.stockMovement.create({
      data: {
        companyId,
        productId,
        tipo: dif > 0 ? "SAIDA" : "ENTRADA",
        quantidade: Math.abs(dif),
        custoUnit: p.precoCusto,
        saldoApos: p.estoque,
        origem: dif > 0 ? "OS" : "DEVOLUCAO",
        origemId: os.id,
        observacao: `OS nº ${os.numero} alterada depois de concluída`,
      },
    });
  }
}

async function estornarPecasOS(tx: Tx, companyId: string, osId: string) {
  const os = await tx.serviceOrder.findUniqueOrThrow({
    where: { id: osId },
    include: { items: true },
  });
  if (!os.pecasBaixadas) return;
  for (const it of os.items) {
    if (it.tipo !== "PECA" || !it.productId) continue;
    const p = await tx.product.findUnique({ where: { id: it.productId } });
    if (!p) continue;
    const saldo = p.estoque + it.quantidade;
    await tx.product.update({ where: { id: p.id }, data: { estoque: saldo } });
    await tx.stockMovement.create({
      data: {
        companyId,
        productId: p.id,
        tipo: "ENTRADA",
        quantidade: it.quantidade,
        custoUnit: p.precoCusto,
        saldoApos: saldo,
        origem: "DEVOLUCAO",
        origemId: os.id,
        observacao: `Cancelamento OS nº ${os.numero}`,
      },
    });
  }
  await tx.serviceOrder.update({
    where: { id: osId },
    data: { pecasBaixadas: false },
  });
}

export async function createServiceOrder(formData: FormData) {
  const { user, db } = await requireDbPermission("ordens_servico");
  const partnerId = optStr(formData.get("partnerId"));
  const descricaoProblema = optStr(formData.get("descricaoProblema"));
  const mec = await lerMecanicoOS(db, formData);
  const kmEntradaRaw = str(formData.get("kmEntrada"));
  const previsao = optStr(formData.get("previsaoEntrega"));

  const os = await db.$transaction(async (tx) => {
    const numero = await nextSeq(tx, user.companyId, "os");
    return tx.serviceOrder.create({
      data: {
        companyId: user.companyId,
        numero,
        partnerId,
        descricaoProblema,
        tecnico: mec.tecnico,
        mecanicoId: mec.mecanicoId ?? null,
        kmEntrada: kmEntradaRaw ? Number(kmEntradaRaw) : null,
        previsaoEntrega: previsao ? new Date(previsao) : null,
      },
    });
  });

  revalidatePath("/ordens-servico");
  redirect(`/ordens-servico/${os.id}`);
}

export async function saveServiceOrder(id: string, formData: FormData) {
  const { user, db } = await requireDbPermission("ordens_servico");
  const os = await db.serviceOrder.findUniqueOrThrow({ where: { id } });
  if (os.status === "ENTREGUE" || os.status === "CANCELADA")
    throw new Error("OS finalizada não pode ser editada.");
  const mec = await lerMecanicoOS(db, formData, os.mecanicoId);

  const rows = parseArrayJson(str(formData.get("itens")), itemRowSchema, "itens");

  // preço de peça do cadastro só o administrador muda
  if (user.role !== "ADMIN") {
    const ids = rows.filter((r) => r.tipo === "PECA" && r.productId).map((r) => r.productId as string);
    const prods = ids.length
      ? await db.product.findMany({ where: { id: { in: ids } }, select: { id: true, precoVenda: true } })
      : [];
    for (const r of rows) {
      const prod = r.tipo === "PECA" ? prods.find((x) => x.id === r.productId) : null;
      if (prod) r.precoUnit = prod.precoVenda;
    }
  }

  // mecânico por serviço: só colaborador desta loja (o db já é da loja)
  const idsMec = [
    ...new Set(rows.filter((r) => r.tipo === "SERVICO" && r.mecanicoId).map((r) => r.mecanicoId as string)),
  ];
  if (idsMec.length) {
    const achados = await db.colaborador.count({ where: { id: { in: idsMec } } });
    if (achados !== idsMec.length)
      throw new Error("Mecânico de algum serviço não encontrado. Atualize a página.");
  }

  let totalPecas = 0;
  let totalServicos = 0;
  const items = rows.map((r) => {
    const total = round(r.quantidade * r.precoUnit - (r.desconto ?? 0));
    if (r.tipo === "PECA") totalPecas += total;
    else totalServicos += total;
    return {
      tipo: r.tipo,
      productId: r.productId || null,
      serviceId: r.serviceId || null,
      descricao: r.descricao,
      quantidade: r.quantidade,
      precoUnit: r.precoUnit,
      desconto: round(r.desconto ?? 0),
      total,
      mecanicoId: r.tipo === "SERVICO" ? r.mecanicoId || null : null,
    };
  });

  const desconto = parseNumber(formData.get("desconto"));
  const total = round(totalPecas + totalServicos - desconto);

  // veículo
  let vehicleId = optStr(formData.get("vehicleId"));
  const vMarca = optStr(formData.get("veiculoMarca"));
  const vModelo = optStr(formData.get("veiculoModelo"));
  const vPlaca = optStr(formData.get("veiculoPlaca"));
  if (!vehicleId && (vMarca || vModelo || vPlaca) && os.partnerId) {
    const novo = await db.vehicle.create({
      data: {
        companyId: user.companyId,
        partnerId: os.partnerId,
        marca: vMarca,
        modelo: vModelo,
        placa: vPlaca,
        ano: optStr(formData.get("veiculoAno")),
        cor: optStr(formData.get("veiculoCor")),
        km: optStr(formData.get("veiculoKm"))
          ? Number(str(formData.get("veiculoKm")))
          : null,
      },
    });
    vehicleId = novo.id;
  }

  const kmEntradaRaw = str(formData.get("kmEntrada"));

  await db.$transaction(async (tx) => {
    // OS já mandada ao caixa: o valor da cobrança acompanha; depois de paga, trava
    const atual = await travarOS(tx, id);
    const { titulo, naFila } = cobrancaDaOS(atual.financialEntries);
    const diferenca = round(total - atual.total);
    if (titulo && Math.abs(diferenca) > 0.009) {
      if (!naFila)
        throw new Error("Esta OS já foi paga no caixa: o valor não pode mais mudar.");
      const novoValor = round(titulo.valor + diferenca);
      if (novoValor <= titulo.valorPago + 0.001)
        throw new Error("Tire a OS do caixa antes de diminuir tanto o valor.");
      await tx.financialEntry.update({ where: { id: titulo.id }, data: { valor: novoValor } });
    }
    if (atual.pecasBaixadas) {
      const antes = await tx.serviceOrderItem.findMany({ where: { serviceOrderId: id } });
      await ajustarPecasOS(tx, user.companyId, atual, antes, items);
    }
    await tx.serviceOrderItem.deleteMany({ where: { serviceOrderId: id } });
    await tx.serviceOrder.update({
      where: { id },
      data: {
        vehicleId,
        tecnico: mec.tecnico,
        ...(mec.mecanicoId !== undefined ? { mecanicoId: mec.mecanicoId } : {}),
        descricaoProblema: optStr(formData.get("descricaoProblema")),
        diagnostico: optStr(formData.get("diagnostico")),
        kmEntrada: kmEntradaRaw ? Number(kmEntradaRaw) : null,
        previsaoEntrega: optStr(formData.get("previsaoEntrega"))
          ? new Date(str(formData.get("previsaoEntrega")))
          : null,
        observacao: optStr(formData.get("observacao")),
        desconto,
        totalPecas: round(totalPecas),
        totalServicos: round(totalServicos),
        total,
        items: { create: items.map((it) => ({ ...it, companyId: user.companyId })) },
      },
    });
  });

  revalidatePath(`/ordens-servico/${id}`);
  revalidatePath("/ordens-servico");
  revalidatePath("/caixa");
  revalidatePath("/produtos");
}

export async function setOSCliente(id: string, formData: FormData) {
  const { db } = await requireDbPermission("ordens_servico");
  const partnerId = optStr(formData.get("partnerId"));
  const os = await db.serviceOrder.findUniqueOrThrow({ where: { id } });
  if (os.status !== "ORCAMENTO")
    throw new Error("O cliente só pode ser alterado enquanto a OS está em orçamento.");
  await db.serviceOrder.update({
    where: { id },
    data: {
      partnerId,
      vehicleId: partnerId === os.partnerId ? undefined : null,
    },
  });
  revalidatePath(`/ordens-servico/${id}`);
}

export async function setOSStatus(id: string, novo: string, formData?: FormData) {
  const { user, db } = await requireDbPermission("ordens_servico");
  const os = await db.serviceOrder.findUniqueOrThrow({ where: { id } });
  if (!(FLUXO[os.status] ?? []).includes(novo))
    throw new Error(`Transição inválida: ${os.status} → ${novo}.`);

  // Cancelar exige motivo mesmo para admin - estamos lidando com dinheiro
  // (peças baixadas voltam ao estoque, pode haver mão de obra já realizada).
  let carimbo: string | undefined;
  if (novo === "CANCELADA") {
    const motivo = str(formData?.get("motivo")).trim();
    if (motivo.length < 5)
      throw new Error("Informe o motivo do cancelamento (mín. 5 caracteres).");
    if (os.status === "ENTREGUE" && user.role !== "ADMIN")
      throw new Error("Só o administrador pode cancelar uma OS já entregue.");
    // Nota autorizada (ou em processamento) precisa ser cancelada antes,
    // senão fica nota válida para uma OS cancelada.
    const notaAtiva = await db.invoice.findFirst({
      where: { serviceOrderId: id, status: { in: ["AUTORIZADA", "PROCESSANDO"] } },
      select: { tipo: true, numero: true },
    });
    if (notaAtiva)
      throw new Error(
        `Cancele primeiro a ${notaAtiva.tipo} nº ${notaAtiva.numero} desta OS (tela da nota).`,
      );
    carimbo = `Cancelada por ${user.nome}${os.status === "ENTREGUE" ? " (após entrega)" : ""}: ${motivo}`;
  }

  await db.$transaction(async (tx) => {
    if (novo === "CONCLUIDA") {
      await baixarPecasOS(tx, user.companyId, id);
      await tx.serviceOrder.update({
        where: { id },
        data: { status: novo, concluidaEm: new Date() },
      });
    } else if (novo === "CANCELADA") {
      // cobrança da OS: sai da fila do caixa; se já foi paga, estorna o dinheiro
      const { financialEntries } = await travarOS(tx, id);
      for (const t of financialEntries) {
        if (t.status === "CANCELADO") continue;
        const baixas = await tx.settlement.findMany({ where: { entryId: t.id } });
        if (baixas.length > 0) {
          if (!can(user, "vendas"))
            throw new Error("Esta OS já foi paga. Só quem opera o caixa pode cancelar.");
          await tx.cashTransaction.deleteMany({
            where: { settlementId: { in: baixas.map((b) => b.id) } },
          });
          await tx.settlement.deleteMany({ where: { entryId: t.id } });
        }
        await tx.financialEntry.update({
          where: { id: t.id },
          data: { status: "CANCELADO", valorPago: 0, pagoEm: null },
        });
      }
      await estornarPecasOS(tx, user.companyId, id);
      await tx.serviceOrder.update({
        where: { id },
        data: {
          status: novo,
          observacao: os.observacao ? `${os.observacao}\n${carimbo}` : carimbo,
        },
      });
    } else {
      await tx.serviceOrder.update({ where: { id }, data: { status: novo } });
    }
  });

  revalidatePath(`/ordens-servico/${id}`);
  revalidatePath("/ordens-servico");
  revalidatePath("/caixa");
  revalidatePath("/financeiro");
  revalidatePath("/");
}

/** Manda a OS pronta para a fila do caixa (título a receber, sem pagamento). */
export async function mandarOSParaCaixa(id: string) {
  const { user, db } = await requireDbPermission("ordens_servico");
  await db.$transaction(async (tx) => {
    const os = await travarOS(tx, id);
    if (!["CONCLUIDA", "ENTREGUE"].includes(os.status))
      throw new Error("Conclua o serviço antes de mandar a OS para o caixa.");
    if (cobrancaDaOS(os.financialEntries).titulo) return; // já está no caixa / já paga

    // Nota autorizada antes já lançou um título a receber: o que está em aberto
    // é trocado por esta cobrança e o que já foi pago é descontado.
    const notas = await tx.invoice.findMany({
      where: { serviceOrderId: id, status: "AUTORIZADA" },
      select: { tipo: true, numero: true, valorTotal: true },
    });
    const titulosNotas = notas.length
      ? await tx.financialEntry.findMany({
          where: {
            tipo: "RECEBER",
            partnerId: os.partnerId,
            status: { not: "CANCELADO" },
            OR: notas.map((n) => ({
              descricao: `${n.tipo} nº ${n.numero}`,
              valor: n.valorTotal,
            })),
          },
        })
      : [];
    if (titulosNotas.some((t) => t.status === "PARCIAL"))
      throw new Error("A nota desta OS já tem pagamento pela metade. Termine de receber em Financeiro > Títulos.");
    const jaPago = titulosNotas.reduce((s, t) => s + t.valorPago, 0);
    const valor = round(os.total - jaPago);
    if (valor <= 0) throw new Error("Esta OS não tem valor a receber.");
    await tx.financialEntry.updateMany({
      where: { id: { in: titulosNotas.filter((t) => t.status === "ABERTO").map((t) => t.id) } },
      data: { status: "CANCELADO", observacao: `Cobrado pela OS nº ${os.numero}` },
    });

    await tx.financialEntry.create({
      data: {
        companyId: user.companyId,
        tipo: "RECEBER",
        status: "ABERTO",
        descricao: `OS nº ${os.numero}`,
        categoria: "Ordem de serviço",
        partnerId: os.partnerId,
        serviceOrderId: id,
        valor,
        vencimento: new Date(),
        observacao: `Enviada ao caixa por ${user.nome}`,
      },
    });
  });
  revalidatePath(`/ordens-servico/${id}`);
  revalidatePath("/ordens-servico");
  revalidatePath("/caixa");
  revalidatePath("/financeiro");
  revalidatePath("/");
}

/** Desfaz o envio ao caixa (só enquanto ninguém recebeu nada). */
export async function tirarOSDoCaixa(id: string) {
  const { db } = await requireDbAnyPermission(["ordens_servico", "vendas"]);
  // condição no where: se o caixa receber ao mesmo tempo, não cancela
  const r = await db.financialEntry.updateMany({
    where: { serviceOrderId: id, status: "ABERTO", formaPagamento: null },
    data: { status: "CANCELADO" },
  });
  if (r.count === 0)
    throw new Error("Só dá para tirar do caixa uma OS que ainda não foi recebida.");
  revalidatePath(`/ordens-servico/${id}`);
  revalidatePath("/ordens-servico");
  revalidatePath("/caixa");
  revalidatePath("/financeiro");
  revalidatePath("/");
}

/** Gera nota(s) fiscal(is) a partir da OS (em rascunho, vinculadas à OS) */
export async function faturarOS(id: string, formData: FormData) {
  const { user, db } = await requireDbPermission("ordens_servico");
  const gerarNfse = str(formData.get("gerarNfse")) === "1";
  const gerarNfe = str(formData.get("gerarNfe")) === "1";
  if (!gerarNfse && !gerarNfe)
    throw new Error("Escolha ao menos um tipo de nota para gerar.");

  const os = await db.serviceOrder.findUniqueOrThrow({
    where: { id },
    include: { items: true, partner: true },
  });
  const company = await db.company.findUniqueOrThrow({ where: { id: user.companyId } });

  const servicos = os.items.filter((i) => i.tipo === "SERVICO");
  const pecas = os.items.filter((i) => i.tipo === "PECA");

  const criadas: string[] = [];

  await db.$transaction(async (tx) => {
    if (gerarNfse && servicos.length > 0) {
      const jaTem = await tx.invoice.findFirst({
        where: { serviceOrderId: id, tipo: "NFSE", status: { not: "CANCELADA" } },
      });
      if (!jaTem) {
        const serviceIds = servicos.map((s) => s.serviceId).filter(Boolean) as string[];
        const svcCat = await tx.service.findMany({ where: { id: { in: serviceIds } } });
        let valorServicos = 0;
        let valorIss = 0;
        const serviceItems = servicos.map((s) => {
          const svc = svcCat.find((x) => x.id === s.serviceId);
          const aliq = svc?.aliquotaIss ?? 0;
          const iss = round((s.total * aliq) / 100);
          valorServicos += s.total;
          valorIss += iss;
          return {
            serviceId: s.serviceId,
            descricao: s.descricao,
            itemListaServico: svc?.itemListaServico ?? null,
            quantidade: s.quantidade,
            valorUnit: s.precoUnit,
            valorTotal: s.total,
            aliquotaIss: aliq,
            valorIss: iss,
            issRetido: svc?.issRetido ?? false,
          };
        });
        const numero = await nextSeq(tx, user.companyId, `nfse-serie-${company.serieNFSe}`);
        const nf = await tx.invoice.create({
          data: {
            companyId: user.companyId,
            tipo: "NFSE",
            numero,
            serie: company.serieNFSe,
            status: "RASCUNHO",
            ambiente: company.ambienteFiscal,
            naturezaOperacao: "Prestação de serviço",
            partnerId: os.partnerId,
            serviceOrderId: id,
            valorServicos: round(valorServicos),
            valorIss: round(valorIss),
            valorTotal: round(valorServicos),
            serviceItems: {
              create: serviceItems.map((it) => ({ ...it, companyId: user.companyId })),
            },
          },
        });
        criadas.push(nf.id);
      }
    }

    if (gerarNfe && pecas.length > 0) {
      const jaTem = await tx.invoice.findFirst({
        where: { serviceOrderId: id, tipo: "NFE", status: { not: "CANCELADA" } },
      });
      if (!jaTem) {
        const prodIds = pecas.map((p) => p.productId).filter(Boolean) as string[];
        const prodCat = await tx.product.findMany({ where: { id: { in: prodIds } } });
        let valorProdutos = 0;
        const items = pecas.map((p) => {
          const prod = prodCat.find((x) => x.id === p.productId);
          valorProdutos += p.total;
          return {
            productId: p.productId,
            codigo: prod?.sku ?? "SEM-COD",
            descricao: p.descricao,
            ncm: prod?.ncm ?? null,
            cfop: prod?.cfopVenda ?? "5102",
            unidade: prod?.unidade ?? "UN",
            quantidade: p.quantidade,
            valorUnit: p.precoUnit,
            desconto: p.desconto,
            valorTotal: p.total,
            cstIcms: prod?.icmsCst ?? "102",
            aliquotaIcms: 0,
            valorIcms: 0,
          };
        });
        const numero = await nextSeq(tx, user.companyId, `nfe-serie-${company.serieNFe}`);
        const nf = await tx.invoice.create({
          data: {
            companyId: user.companyId,
            tipo: "NFE",
            numero,
            serie: company.serieNFe,
            status: "RASCUNHO",
            ambiente: company.ambienteFiscal,
            naturezaOperacao: "Venda de mercadoria (OS)",
            partnerId: os.partnerId,
            serviceOrderId: id,
            baixaEstoque: false, // estoque controlado pela OS
            valorProdutos: round(valorProdutos),
            valorTotal: round(valorProdutos),
            items: { create: items.map((it) => ({ ...it, companyId: user.companyId })) },
          },
        });
        criadas.push(nf.id);
        // garante baixa de estoque das peças
        await baixarPecasOS(tx, user.companyId, id);
      }
    }
  });

  revalidatePath(`/ordens-servico/${id}`);
  revalidatePath("/notas");
  if (criadas.length === 1) redirect(`/notas/${criadas[0]}`);
  redirect(`/ordens-servico/${id}`);
}

export async function deleteServiceOrder(id: string) {
  const { db } = await requireDbPermission("ordens_servico");
  const os = await db.serviceOrder.findUnique({ where: { id } });
  if (os) {
    if (!["ORCAMENTO", "CANCELADA"].includes(os.status))
      throw new Error("Só é possível excluir OS em orçamento ou cancelada. Cancele a OS antes.");
    // Nota cancelada não impede: ela continua em Notas Fiscais (só perde o
    // vínculo com a OS). Nota ainda válida/rascunho precisa ser resolvida antes.
    const notasAtivas = await db.invoice.count({
      where: { serviceOrderId: id, status: { not: "CANCELADA" } },
    });
    if (notasAtivas > 0)
      throw new Error("Existem notas desta OS que não estão canceladas. Cancele-as antes.");
    await db.serviceOrder.delete({ where: { id } });
  }
  revalidatePath("/ordens-servico");
  revalidatePath("/");
  redirect("/ordens-servico");
}

/**
 * Botão WhatsApp da OS com cliente sem celular válido: o número digitado na
 * hora fica salvo no cadastro do cliente (próxima vez já vai direto).
 */
export async function salvarCelularClienteOS(osId: string, celular: string) {
  const { db } = await requireDbPermission("ordens_servico");
  const digitos = celular.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 13) return;
  const os = await db.serviceOrder.findUnique({ where: { id: osId }, select: { partnerId: true } });
  if (!os?.partnerId) return;
  await db.partner.update({ where: { id: os.partnerId }, data: { celular: celular.trim() } });
  revalidatePath(`/ordens-servico/${osId}`);
}
