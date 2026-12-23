import type { ScopedDb } from "@/lib/tenant-db";
import { fimDoDia, hojeISO, inicioDoDia } from "@/lib/fuso";

/**
 * Comissões de vendedores e mecânicos (cadastro em Configurações → Vendedores
 * e mecânicos).
 *
 * Regras:
 * - Vendedor: % de "Comissão sobre peças" em cima das PEÇAS das vendas
 *   FINALIZADAS em que ele foi escolhido como vendedor.
 * - Mecânico: % de "Comissão sobre mão de obra" em cima dos SERVIÇOS que ele
 *   fez — linha de serviço do PDV com ele como mecânico + serviços das OS
 *   CONCLUÍDAS/ENTREGUES feitos por ele. Na OS cada serviço pode ter o seu
 *   mecânico (dois ou mais mecânicos na mesma OS); serviço sem mecânico
 *   escolhido vai para o mecânico principal da OS.
 * - O desconto geral da venda/OS é repartido proporcionalmente entre os itens
 *   (a comissão é sobre o que o cliente pagou de fato).
 * - Venda/OS cancelada não entra. A data que vale é a da finalização da venda
 *   e a da conclusão da OS.
 * - Usa o % atual do cadastro (mudou o %, o relatório recalcula).
 */

export const FUNCOES = [
  { key: "VENDEDOR", label: "Vendedor" },
  { key: "MECANICO", label: "Mecânico" },
  { key: "AMBOS", label: "Vendedor e mecânico" },
] as const;

export const FUNCAO_LABEL: Record<string, string> = Object.fromEntries(
  FUNCOES.map((f) => [f.key, f.label]),
);

export const ehVendedor = (funcao: string) => funcao === "VENDEDOR" || funcao === "AMBOS";
export const ehMecanico = (funcao: string) => funcao === "MECANICO" || funcao === "AMBOS";

/** Categoria usada no contas a pagar (o DRE já joga "comiss..." em Pessoal). */
export const CATEGORIA_COMISSAO = "Comissões";

/** Marca na observação do título p/ saber que a comissão do mês já foi lançada. */
export const marcaComissao = (colaboradorId: string, mes: string) =>
  `comissao:${colaboradorId}:${mes}`;

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface ColaboradorOpcao {
  id: string;
  codigo: number;
  nome: string;
  funcao: string;
}

/** Ativos, por código — para os campos de escolha do PDV, caixa e OS. */
export async function listarColaboradores(db: ScopedDb): Promise<ColaboradorOpcao[]> {
  return db.colaborador.findMany({
    where: { ativo: true },
    orderBy: { codigo: "asc" },
    select: { id: true, codigo: true, nome: true, funcao: true },
  });
}

/** Confere que o id é de um colaborador desta loja (ativo). Vazio → null. */
export async function colaboradorValido(
  db: ScopedDb,
  id: string | null | undefined,
): Promise<{ id: string; nome: string; codigo: number } | null> {
  const v = (id ?? "").trim();
  if (!v) return null;
  const c = await db.colaborador.findFirst({
    where: { id: v, ativo: true },
    select: { id: true, nome: true, codigo: true },
  });
  if (!c) throw new Error("Vendedor/mecânico não encontrado ou inativo. Atualize a página.");
  return c;
}

/** "AAAA-MM" válido ou o mês atual. */
export function mesOuAtual(mes: string | null | undefined): string {
  return mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : hojeISO().slice(0, 7);
}

export function intervaloDoMes(mes: string): { de: Date; ate: Date } {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return {
    de: inicioDoDia(`${mes}-01`),
    ate: fimDoDia(`${mes}-${String(ultimo).padStart(2, "0")}`),
  };
}

/** Os últimos `n` meses ("AAAA-MM"), do atual para trás. */
export function ultimosMeses(n: number): string[] {
  const [a, m] = hojeISO().split("-").map(Number);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(a, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export function nomeMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]}/${a}`;
}

export interface LinhaComissao {
  data: Date;
  origem: "VENDA" | "OS";
  numero: number;
  /** id da venda ou da OS (para o link) */
  refId: string;
  cliente: string | null;
  tipo: "PECAS" | "MAO_DE_OBRA";
  base: number;
  pct: number;
  comissao: number;
}

export interface ResumoComissao {
  colaborador: {
    id: string;
    codigo: number;
    nome: string;
    funcao: string;
    comissaoPecas: number;
    comissaoServicos: number;
    ativo: boolean;
  };
  basePecas: number;
  baseServicos: number;
  comissaoPecas: number;
  comissaoServicos: number;
  total: number;
  linhas: LinhaComissao[];
}

/** Fator do desconto/acréscimo geral: total pago ÷ soma dos itens. */
function fator(somaItens: number, desconto: number) {
  if (somaItens <= 0) return 1;
  return Math.max(0, (somaItens - Math.max(0, desconto)) / somaItens);
}

export async function calcularComissoes(
  db: ScopedDb,
  de: Date,
  ate: Date,
): Promise<ResumoComissao[]> {
  const [colabs, vendas, ordens] = await Promise.all([
    db.colaborador.findMany({ orderBy: { codigo: "asc" } }),
    db.sale.findMany({
      where: {
        status: "FINALIZADA",
        finalizadaEm: { gte: de, lte: ate },
        OR: [{ vendedorId: { not: null } }, { items: { some: { mecanicoId: { not: null } } } }],
      },
      select: {
        id: true,
        numero: true,
        finalizadaEm: true,
        createdAt: true,
        desconto: true,
        vendedorId: true,
        partner: { select: { nome: true } },
        items: { select: { tipo: true, total: true, mecanicoId: true } },
      },
      orderBy: { finalizadaEm: "asc" },
    }),
    db.serviceOrder.findMany({
      where: {
        status: { in: ["CONCLUIDA", "ENTREGUE"] },
        concluidaEm: { gte: de, lte: ate },
        OR: [{ mecanicoId: { not: null } }, { items: { some: { mecanicoId: { not: null } } } }],
      },
      select: {
        id: true,
        numero: true,
        concluidaEm: true,
        desconto: true,
        mecanicoId: true,
        totalPecas: true,
        totalServicos: true,
        partner: { select: { nome: true } },
        items: { select: { tipo: true, total: true, mecanicoId: true } },
      },
      orderBy: { concluidaEm: "asc" },
    }),
  ]);

  const mapa = new Map<string, ResumoComissao>();
  for (const c of colabs) {
    mapa.set(c.id, {
      colaborador: {
        id: c.id,
        codigo: c.codigo,
        nome: c.nome,
        funcao: c.funcao,
        comissaoPecas: c.comissaoPecas,
        comissaoServicos: c.comissaoServicos,
        ativo: c.ativo,
      },
      basePecas: 0,
      baseServicos: 0,
      comissaoPecas: 0,
      comissaoServicos: 0,
      total: 0,
      linhas: [],
    });
  }

  const add = (colabId: string, l: Omit<LinhaComissao, "pct" | "comissao">) => {
    const r = mapa.get(colabId);
    if (!r || l.base <= 0.004) return;
    const pct = l.tipo === "PECAS" ? r.colaborador.comissaoPecas : r.colaborador.comissaoServicos;
    const comissao = r2((l.base * pct) / 100);
    r.linhas.push({ ...l, base: r2(l.base), pct, comissao });
    if (l.tipo === "PECAS") {
      r.basePecas += l.base;
      r.comissaoPecas += comissao;
    } else {
      r.baseServicos += l.base;
      r.comissaoServicos += comissao;
    }
  };

  for (const v of vendas) {
    const soma = v.items.reduce((s, it) => s + it.total, 0);
    const f = fator(soma, v.desconto);
    const base = {
      data: v.finalizadaEm ?? v.createdAt,
      origem: "VENDA" as const,
      numero: v.numero,
      refId: v.id,
      cliente: v.partner?.nome ?? null,
    };
    if (v.vendedorId) {
      const pecas = v.items.filter((it) => it.tipo !== "SERVICO").reduce((s, it) => s + it.total, 0);
      add(v.vendedorId, { ...base, tipo: "PECAS", base: pecas * f });
    }
    // mão de obra por mecânico (uma linha por mecânico na venda)
    const porMec = new Map<string, number>();
    for (const it of v.items) {
      if (it.tipo !== "SERVICO" || !it.mecanicoId) continue;
      porMec.set(it.mecanicoId, (porMec.get(it.mecanicoId) ?? 0) + it.total);
    }
    for (const [mecId, valor] of porMec) {
      add(mecId, { ...base, tipo: "MAO_DE_OBRA", base: valor * f });
    }
  }

  for (const os of ordens) {
    const f = fator(os.totalPecas + os.totalServicos, os.desconto);
    // mão de obra por mecânico: o do serviço ou, se vazio, o principal da OS
    const porMec = new Map<string, number>();
    for (const it of os.items) {
      if (it.tipo !== "SERVICO") continue;
      const mecId = it.mecanicoId ?? os.mecanicoId;
      if (!mecId) continue;
      porMec.set(mecId, (porMec.get(mecId) ?? 0) + it.total);
    }
    for (const [mecId, valor] of porMec) {
      add(mecId, {
        data: os.concluidaEm ?? new Date(),
        origem: "OS",
        numero: os.numero,
        refId: os.id,
        cliente: os.partner?.nome ?? null,
        tipo: "MAO_DE_OBRA",
        base: valor * f,
      });
    }
  }

  return [...mapa.values()]
    .map((r) => ({
      ...r,
      basePecas: r2(r.basePecas),
      baseServicos: r2(r.baseServicos),
      comissaoPecas: r2(r.comissaoPecas),
      comissaoServicos: r2(r.comissaoServicos),
      total: r2(r.comissaoPecas + r.comissaoServicos),
      linhas: r.linhas.sort((a, b) => a.data.getTime() - b.data.getTime()),
    }))
    .filter((r) => r.colaborador.ativo || r.linhas.length > 0);
}

/** Vendedores ativos + o já escolhido na venda (mesmo que inativado depois). */
export async function opcoesVendedores(
  db: ScopedDb,
  atualId: string | null,
): Promise<ColaboradorOpcao[]> {
  const lista = (await listarColaboradores(db)).filter((c) => ehVendedor(c.funcao));
  if (atualId && !lista.some((c) => c.id === atualId)) {
    const c = await db.colaborador.findFirst({
      where: { id: atualId },
      select: { id: true, codigo: true, nome: true, funcao: true },
    });
    if (c) lista.push({ ...c, nome: `${c.nome} (inativo)` });
  }
  return lista;
}

/** Opções de mecânico (ativos + o já escolhido, mesmo que inativado depois). */
export async function opcoesMecanicos(
  db: ScopedDb,
  atualId: string | null | (string | null)[],
): Promise<ColaboradorOpcao[]> {
  const lista = (await listarColaboradores(db)).filter((c) => ehMecanico(c.funcao));
  const faltam = [...new Set([atualId].flat())].filter(
    (id): id is string => !!id && !lista.some((c) => c.id === id),
  );
  if (faltam.length) {
    const extras = await db.colaborador.findMany({
      where: { id: { in: faltam } },
      select: { id: true, codigo: true, nome: true, funcao: true, ativo: true },
    });
    for (const { ativo, ...c } of extras)
      lista.push({ ...c, nome: ativo ? c.nome : `${c.nome} (inativo)` });
  }
  return lista;
}

/**
 * Técnico/mecânico da OS vindo do formulário. Com o campo `mecanicoId`
 * (loja com mecânicos cadastrados) grava o id + o nome em `tecnico`; sem ele,
 * segue o texto livre antigo e não mexe no mecânico.
 */
export async function lerMecanicoOS(
  db: ScopedDb,
  formData: FormData,
  atualId: string | null = null,
): Promise<{ tecnico: string | null; mecanicoId?: string | null }> {
  const texto = String(formData.get("tecnico") ?? "").trim() || null;
  if (!formData.has("mecanicoId")) return { tecnico: texto };
  const id = String(formData.get("mecanicoId") ?? "").trim();
  if (!id) return { tecnico: null, mecanicoId: null };
  if (id === atualId) {
    const c = await db.colaborador.findFirst({ where: { id }, select: { nome: true } });
    return { tecnico: c?.nome ?? texto, mecanicoId: id };
  }
  const c = await colaboradorValido(db, id);
  return { tecnico: c?.nome ?? null, mecanicoId: c?.id ?? null };
}
