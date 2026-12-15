import { prisma } from "@/lib/db";
import { scopedDb } from "@/lib/tenant-db";
import { montarDre } from "@/lib/dre";
import { resolvePeriod } from "@/lib/period";
import { enviarEmail } from "@/lib/email";
import { situacaoAssinatura } from "@/lib/assinatura";
import { PLATAFORMA_COMPANY_ID } from "@/lib/auth";
import { diaISO } from "@/lib/fuso";

/**
 * Relatório do mês anterior por e-mail para os administradores de cada loja.
 * Roda junto com o cron diário de /api/cron/aviso-vencimento: nos dias 1 a 5
 * do mês envia (se ainda não enviou) o resumo do mês que fechou. Os dias extras
 * cobrem o caso de o cron falhar no dia 1.
 *
 * O controle de "já enviado" usa a tabela AvisoVencimento (tipo
 * "relatorio_mensal", venceRef = dia 1 do mês do relatório), que já tem a
 * chave única (empresa, tipo, data) — sem migração nova.
 */

const TIPO = "relatorio_mensal";
const DIAS_PARA_ENVIAR = 5;

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** margem do DRE já vem em % (ex.: 23.4) */
const pct = (v: number) => `${v.toFixed(1).replace(".", ",")}%`;

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function ymd(d: Date) {
  return diaISO(d);
}

/** Mês anterior a `agora`: { ano, mes (0-11), de, ate, ref } */
export function mesAnterior(agora: Date) {
  const ano = agora.getMonth() === 0 ? agora.getFullYear() - 1 : agora.getFullYear();
  const mes = (agora.getMonth() + 11) % 12;
  const primeiro = new Date(Date.UTC(ano, mes, 1));
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0));
  return { ano, mes, deStr: ymd(primeiro), ateStr: ymd(ultimo), ref: primeiro };
}

export interface ResumoMes {
  faturamento: number;
  resultado: number;
  margemLiquida: number;
  vendas: number;
  ticketMedio: number;
  osConcluidas: number;
  maisVendidos: { nome: string; quantidade: number; total: number }[];
  receberAtrasado: number;
  pagarAtrasado: number;
  faturamentoAnterior: number | null;
}

export async function montarResumoMes(
  companyId: string,
  deStr: string,
  ateStr: string,
  agora: Date = new Date(),
): Promise<ResumoMes> {
  const db = scopedDb(companyId);
  const periodo = resolvePeriod({ de: deStr, ate: ateStr });
  const range = { gte: periodo.de, lte: periodo.ate };

  // mês antes do relatório, para comparar o faturamento
  const deAnt = new Date(periodo.de);
  deAnt.setMonth(deAnt.getMonth() - 1);
  const ateAnt = new Date(periodo.de.getTime() - 1);
  const periodoAnt = resolvePeriod({ de: ymd(deAnt), ate: ymd(ateAnt) });

  const [dre, dreAnt, vendas, osConcluidas, titulos] = await Promise.all([
    montarDre(db, periodo),
    montarDre(db, periodoAnt).catch(() => null),
    db.sale.findMany({
      where: { status: "FINALIZADA", finalizadaEm: range },
      select: {
        total: true,
        items: { select: { descricao: true, quantidade: true, total: true, tipo: true } },
      },
    }),
    db.serviceOrder.count({ where: { concluidaEm: range } }),
    db.financialEntry.findMany({
      where: { status: { in: ["ABERTO", "PARCIAL"] }, vencimento: { lt: agora } },
      select: { tipo: true, valor: true, valorPago: true },
    }),
  ]);

  const porItem = new Map<string, { nome: string; quantidade: number; total: number }>();
  for (const v of vendas) {
    for (const it of v.items) {
      if (it.tipo === "SERVICO") continue;
      const atual = porItem.get(it.descricao) ?? { nome: it.descricao, quantidade: 0, total: 0 };
      atual.quantidade += it.quantidade;
      atual.total += it.total;
      porItem.set(it.descricao, atual);
    }
  }
  const maisVendidos = [...porItem.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  const somaVendas = vendas.reduce((s, v) => s + v.total, 0);
  const emAberto = (tipo: string) =>
    titulos
      .filter((t) => t.tipo === tipo)
      .reduce((s, t) => s + Math.max(0, t.valor - t.valorPago), 0);

  return {
    faturamento: dre.receitaBruta,
    resultado: dre.resultado,
    margemLiquida: dre.margemLiquida,
    vendas: vendas.length,
    ticketMedio: vendas.length ? somaVendas / vendas.length : 0,
    osConcluidas,
    maisVendidos,
    receberAtrasado: emAberto("RECEBER"),
    pagarAtrasado: emAberto("PAGAR"),
    faturamentoAnterior: dreAnt ? dreAnt.receitaBruta : null,
  };
}

function cartao(rotulo: string, valor: string, cor = "#111") {
  return `<td style="padding:12px 14px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;width:50%">
    <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em">${rotulo}</div>
    <div style="font-size:22px;font-weight:700;color:${cor};margin-top:2px">${valor}</div>
  </td>`;
}

export function htmlRelatorio(empresa: string, mesNome: string, r: ResumoMes, siteUrl: string) {
  let comparacao = "";
  if (r.faturamentoAnterior && r.faturamentoAnterior > 0.01) {
    const variacao = ((r.faturamento - r.faturamentoAnterior) / r.faturamentoAnterior) * 100;
    const sobe = variacao >= 0;
    comparacao = `<div style="font-size:13px;color:${sobe ? "#15803d" : "#b91c1c"};margin-top:4px">
      ${sobe ? "▲" : "▼"} ${Math.abs(variacao).toFixed(1)}% em relação ao mês anterior (${brl(r.faturamentoAnterior)})</div>`;
  }

  const linhasTop = r.maisVendidos.length
    ? r.maisVendidos
        .map(
          (p, i) => `<tr>
          <td style="padding:6px 0;border-bottom:1px solid #f3f4f6">${i + 1}. ${p.nome}</td>
          <td style="padding:6px 0;border-bottom:1px solid #f3f4f6;text-align:right;white-space:nowrap">${p.quantidade.toLocaleString("pt-BR")} un</td>
          <td style="padding:6px 0 6px 12px;border-bottom:1px solid #f3f4f6;text-align:right;white-space:nowrap">${brl(p.total)}</td>
        </tr>`,
        )
        .join("")
    : `<tr><td style="color:#6b7280">Nenhuma venda de peça no mês.</td></tr>`;

  const alertas: string[] = [];
  if (r.receberAtrasado > 0.01)
    alertas.push(`Clientes com pagamento em atraso: <b>${brl(r.receberAtrasado)}</b>`);
  if (r.pagarAtrasado > 0.01)
    alertas.push(`Contas da loja vencidas e não pagas: <b>${brl(r.pagarAtrasado)}</b>`);

  return `<div style="font-family:Segoe UI,Arial,sans-serif;background:#f3f4f6;padding:24px 12px;color:#111">
  <div style="max-width:560px;margin:0 auto">
    <div style="background:#1d4ed8;color:#fff;border-radius:12px 12px 0 0;padding:18px 20px">
      <div style="font-size:13px;opacity:.85">Auto Peças System · Relatório mensal</div>
      <div style="font-size:20px;font-weight:700;margin-top:2px">${empresa}</div>
      <div style="font-size:14px;margin-top:2px">Resultado de ${mesNome}</div>
    </div>
    <div style="background:#f9fafb;border-radius:0 0 12px 12px;padding:18px 16px">
      <div style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px">
        <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em">Faturamento do mês</div>
        <div style="font-size:30px;font-weight:800;margin-top:2px">${brl(r.faturamento)}</div>
        ${comparacao}
      </div>
      <table style="width:100%;border-collapse:separate;border-spacing:0 10px;margin-top:4px"><tr>
        ${cartao("Lucro do mês", brl(r.resultado), r.resultado >= 0 ? "#15803d" : "#b91c1c")}
        <td style="width:10px"></td>
        ${cartao("Margem", pct(r.margemLiquida))}
      </tr><tr>
        ${cartao("Vendas no balcão", `${r.vendas} · média ${brl(r.ticketMedio)}`)}
        <td style="width:10px"></td>
        ${cartao("OS concluídas", String(r.osConcluidas))}
      </tr></table>
      <div style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px;margin-top:4px">
        <div style="font-weight:700;margin-bottom:6px">Peças que mais venderam</div>
        <table style="width:100%;border-collapse:collapse;font-size:14px">${linhasTop}</table>
      </div>
      ${
        alertas.length
          ? `<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:12px 14px;margin-top:12px;font-size:14px">
          <div style="font-weight:700;margin-bottom:4px">Atenção</div>${alertas.map((a) => `<div>${a}</div>`).join("")}</div>`
          : ""
      }
      <div style="text-align:center;margin-top:18px">
        <a href="${siteUrl}/relatorios/dre" style="background:#1d4ed8;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;display:inline-block">Ver relatório completo no sistema</a>
      </div>
      <div style="font-size:12px;color:#6b7280;text-align:center;margin-top:14px">
        Lucro calculado pelo DRE do sistema: vendas e serviços menos custo das peças, impostos e despesas lançadas no caixa.
      </div>
    </div>
  </div>
</div>`;
}

export type ResultadoRelatorio = { companyId: string; sucesso: boolean; erro?: string };

export async function enviarRelatoriosMensais(
  agora: Date = new Date(),
): Promise<ResultadoRelatorio[]> {
  if (agora.getDate() > DIAS_PARA_ENVIAR) return [];
  const { mes, ano, deStr, ateStr, ref } = mesAnterior(agora);
  const mesNome = `${MESES[mes]} de ${ano}`;
  const siteUrl = (process.env.SITE_URL || "https://sistemanegocios.com.br").replace(/\/$/, "");

  const empresas = await prisma.company.findMany({
    where: {
      id: { not: PLATAFORMA_COMPANY_ID },
      assinaturaStatus: { in: ["ATIVA", "TESTE"] },
      createdAt: { lt: new Date(`${ateStr}T23:59:59Z`) },
    },
    include: { users: { where: { role: "ADMIN", ativo: true }, select: { email: true } } },
  });

  const resultados: ResultadoRelatorio[] = [];
  for (const empresa of empresas) {
    if (situacaoAssinatura(empresa, agora).bloqueada) continue;
    const destinatarios = [...new Set(empresa.users.map((u) => u.email))];
    if (destinatarios.length === 0) continue;

    const jaEnviado = await prisma.avisoVencimento.findUnique({
      where: { companyId_tipo_venceRef: { companyId: empresa.id, tipo: TIPO, venceRef: ref } },
    });
    if (jaEnviado) continue;

    let sucesso = true;
    let erro: string | undefined;
    try {
      const resumo = await montarResumoMes(empresa.id, deStr, ateStr, agora);
      const nome = empresa.nomeFantasia || empresa.razaoSocial;
      const html = htmlRelatorio(nome, mesNome, resumo, siteUrl);
      for (const email of destinatarios) {
        await enviarEmail({
          to: email,
          subject: `Relatório de ${mesNome}: faturamento ${brl(resumo.faturamento)}`,
          html,
        });
      }
    } catch (e) {
      sucesso = false;
      erro = e instanceof Error ? e.message : String(e);
    }

    await prisma.avisoVencimento.create({
      data: {
        companyId: empresa.id,
        tipo: TIPO,
        venceRef: ref,
        destinatarios: destinatarios.join(","),
        sucesso,
        erro,
      },
    });
    resultados.push({ companyId: empresa.id, sucesso, erro });
  }
  return resultados;
}
