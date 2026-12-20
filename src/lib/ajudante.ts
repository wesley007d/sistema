import type { User } from "@prisma/client";
import { can } from "@/lib/auth";
import { buscaPorPalavras, relevancia } from "@/lib/busca";
import { getOpenCashSession, resumoSessaoCaixa } from "@/lib/caixa";
import { date, dateTime, formatCpfCnpj, money, num } from "@/lib/format";
import { diaISO, fimDoDia, inicioDoDia, mesAtualISO } from "@/lib/fuso";
import { FILTRO_CREDIARIO } from "@/lib/os-caixa";
import type { ScopedDb } from "@/lib/tenant-db";

/**
 * Ajudante do sistema: responde perguntas do dia a dia SEM inteligência
 * artificial e sem serviço externo (custo zero). Reconhece palavras-chave e
 * consulta o banco da própria loja. Só lê, nunca grava nada.
 *
 * Toda resposta com dados confere a permissão do usuário, igual às telas.
 */

export interface ItemResposta {
  titulo: string;
  detalhe?: string;
  href?: string;
}
export interface Resposta {
  texto: string;
  passos?: string[];
  itens?: ItemResposta[];
  link?: { href: string; label: string };
}

const EM_ABERTO = { in: ["ABERTO", "PARCIAL"] };
const SEM_PERMISSAO: Resposta = {
  texto: "Seu usuário não tem acesso a essa informação. Peça ao administrador da loja.",
};

export const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// ---------- passo a passo ----------

interface Guia {
  quando: RegExp;
  perms: string[];
  adminOnly?: boolean;
  titulo: string;
  passos: string[];
  link: { href: string; label: string };
}

/** A ordem importa: o primeiro que combinar é o usado. */
const GUIAS: Guia[] = [
  {
    quando: /(troca|muda|altera|redefin).*senha/,
    perms: ["dashboard"],
    titulo: "Para trocar a sua senha:",
    passos: ["Clique no seu nome, no fim do menu.", "Preencha a senha atual e a nova e salve."],
    link: { href: "/perfil", label: "Abrir meu perfil" },
  },
  {
    quando: /(cadastr|cria|adiciona|novo).*(usuario|funcionario|vendedor)/,
    perms: ["configuracoes"],
    adminOnly: true,
    titulo: "Para cadastrar um funcionário:",
    passos: [
      "Abra Usuários e permissões.",
      "Preencha nome, e-mail e senha inicial.",
      "Marque os módulos que ele pode usar e clique em Criar usuário.",
    ],
    link: { href: "/configuracoes/usuarios", label: "Abrir usuários" },
  },
  {
    quando: /sangria|(retira|tira).*(dinheiro|caixa)/,
    perms: ["financeiro", "financeiro_caixa"],
    titulo: "Para lançar uma sangria:",
    passos: [
      "Abra o Caixa do Financeiro.",
      "Em Tipo, escolha “Saída: sangria (retirada do caixa)”.",
      "Informe valor e descrição e clique em Lançar.",
    ],
    link: { href: "/financeiro/caixa", label: "Abrir caixa do financeiro" },
  },
  {
    quando: /fecha.*caixa/,
    perms: ["vendas"],
    titulo: "Para fechar o caixa:",
    passos: [
      "Abra o Caixa e clique em “Fechar caixa”.",
      "Conte o dinheiro da gaveta e preencha o formulário.",
      "Confira a diferença e confirme.",
    ],
    link: { href: "/caixa", label: "Abrir o caixa" },
  },
  {
    quando: /abr.*caixa/,
    perms: ["vendas"],
    titulo: "Para abrir o caixa:",
    passos: ["Abra a tela Caixa.", "Informe o fundo de troco e confirme a abertura."],
    link: { href: "/caixa", label: "Abrir o caixa" },
  },
  {
    quando: /(cancel|estorn|desfaz|desfac|devol).*venda/,
    perms: ["vendas"],
    titulo: "Para cancelar uma venda:",
    passos: [
      "Abra Vendas (lista) e clique na venda.",
      "Clique em Cancelar venda e confirme. O estoque volta sozinho.",
    ],
    link: { href: "/vendas", label: "Abrir vendas" },
  },
  {
    quando: /orcamento/,
    perms: ["vendas", "pdv"],
    titulo: "Para fazer um orçamento:",
    passos: [
      "Abra o PDV, escolha o cliente e adicione as peças.",
      "Clique em “Salvar como orçamento”.",
      "Ele fica guardado no menu Orçamentos.",
    ],
    link: { href: "/vendas/pdv", label: "Abrir o PDV" },
  },
  {
    quando: /(\bos\b|ordem de servico|ordens de servico)/,
    perms: ["ordens_servico"],
    titulo: "Para fazer uma ordem de serviço:",
    passos: [
      "Clique em Nova OS, informe cliente, técnico e problema e clique em Abrir OS.",
      "Na tela seguinte, adicione as peças e os serviços.",
      "Quando terminar, clique em “Concluir serviço”.",
      "Clique em “Mandar para o caixa” para receber.",
    ],
    link: { href: "/ordens-servico/nova", label: "Abrir nova OS" },
  },
  {
    quando: /(import|lanc|da entrada|dar entrada).*(xml|nota|mercadoria)|\bxml\b/,
    perms: ["xml"],
    titulo: "Para dar entrada na nota de compra:",
    passos: [
      "Abra XML, escolha o arquivo e clique em Importar.",
      "Abra a nota e confira os produtos vinculados.",
      "Informe se já pagou ou vai pagar depois e clique em “Lançar em estoque”.",
    ],
    link: { href: "/xml", label: "Abrir XML" },
  },
  {
    quando: /(emit|tira|faz|faco|fazer|gera).*(nota|nfe|nf e|nfse)/,
    perms: ["notas"],
    titulo: "Para emitir uma nota fiscal:",
    passos: [
      "Abra Notas Fiscais.",
      "Clique em “+ NF-e produto” para peças ou “+ NFS-e serviço” para serviços.",
      "Confira os dados e siga a emissão na tela.",
    ],
    link: { href: "/notas", label: "Abrir notas fiscais" },
  },
  {
    quando: /etiqueta/,
    perms: ["produtos"],
    titulo: "Para imprimir etiquetas:",
    passos: [
      "Abra o produto na lista de Produtos / Peças.",
      "Em “Etiqueta com código de barras”, informe a quantidade e clique em Gerar etiquetas.",
    ],
    link: { href: "/produtos", label: "Abrir produtos" },
  },
  {
    quando: /(ajust|acert|corrig|muda|altera|entrada).*estoque/,
    perms: ["produtos"],
    titulo: "Para acertar o estoque de uma peça:",
    passos: [
      "Abra o produto e vá em “Movimentar estoque”.",
      "Escolha Entrada, Saída ou “Ajuste (definir saldo)”.",
      "Informe a quantidade e clique em Registrar.",
    ],
    link: { href: "/produtos", label: "Abrir produtos" },
  },
  {
    quando: /(cadastr|cria|adiciona|novo|nova).*(produto|peca|mercadoria)/,
    perms: ["produtos"],
    titulo: "Para cadastrar uma peça:",
    passos: ["Clique em “+ Novo produto”.", "Preencha nome, preço e estoque e salve."],
    link: { href: "/produtos/novo", label: "Cadastrar produto" },
  },
  {
    quando: /(cadastr|cria|adiciona|novo).*(cliente|fornecedor)/,
    perms: ["parceiros"],
    titulo: "Para cadastrar um cliente ou fornecedor:",
    passos: ["Clique em “+ Novo cadastro”.", "Escolha o tipo, preencha os dados e salve."],
    link: { href: "/parceiros/novo", label: "Novo cadastro" },
  },
  {
    quando: /(receb|baixa|pag).*(crediario|fiado|conta|titulo|divida|boleto)/,
    perms: ["financeiro", "financeiro_caixa"],
    titulo: "Para dar baixa em uma conta:",
    passos: [
      "Abra os títulos do Financeiro e procure pelo nome.",
      "Clique em “Dar baixa”, confira valor, data e forma e clique em Baixar.",
    ],
    link: { href: "/financeiro/titulos", label: "Abrir títulos" },
  },
  {
    quando: /(vender|(faz|faco|fazer|lanca|nova).*venda)/,
    perms: ["vendas", "pdv"],
    titulo: "Para fazer uma venda:",
    passos: [
      "Abra o PDV e adicione as peças pelo nome ou código de barras.",
      "Escolha o cliente e a forma de pagamento.",
      "Finalize ou envie a venda ao caixa.",
    ],
    link: { href: "/vendas/pdv", label: "Abrir o PDV" },
  },
];

function responderGuia(user: User, p: string): Resposta | null {
  const g = GUIAS.find((x) => x.quando.test(p));
  if (!g) return null;
  if ((g.adminOnly && user.role !== "ADMIN") || !g.perms.some((k) => can(user, k)))
    return { texto: "Seu usuário não tem acesso a essa função. Peça ao administrador da loja." };
  return { texto: g.titulo, passos: g.passos, link: g.link };
}

// ---------- extrair o nome da peça / cliente da frase ----------

const PALAVRAS_VAZIAS = new Set(
  (
    "a o as os um uma uns umas de da do das dos na no nas nos em e ou para pra pro por com sem que " +
    "eu me meu minha voce ele ela tem temos ter tenho tinha ha existe quanto quantos quanta quantas " +
    "qual quais quem esta estao ta tao e foi ser custa custam preco precos valor valores estoque " +
    "produto produtos peca pecas cliente clientes fornecedor telefone celular contato whatsapp numero " +
    "deve devem devendo devedor devedores devia fiado crediario divida total ainda aqui loja sistema " +
    "procura procurar busca buscar ver mostra mostrar quero saber onde fica localizacao prateleira " +
    "favor hoje agora aberto aberta conta contas receber"
  ).split(" "),
);

/** Tira as palavras da pergunta e deixa só o que deve ser procurado. */
export function termoDaPergunta(pergunta: string): string {
  return pergunta
    .replace(/[?!.,;:"]+(?=\s|$)/g, " ")
    .split(/\s+/)
    .filter((w) => w && !PALAVRAS_VAZIAS.has(normalizar(w)))
    .join(" ")
    .trim();
}

/** Mesmo termo escrito de outros jeitos: sem acento e no singular. */
function variacoes(termo: string): string[] {
  const semAcento = termo.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const singular = semAcento
    .split(" ")
    .map((w) => (w.length > 4 ? w.replace(/s$/i, "") : w))
    .join(" ");
  return [...new Set([termo, semAcento, singular])];
}

/** Ids dos clientes com esse nome, ignorando acentos. */
async function acharPessoas(db: ScopedDb, termo: string) {
  const palavras = normalizar(termo).split(" ").filter(Boolean);
  if (palavras.length === 0) return [];
  const todos = await db.partner.findMany({
    where: { ativo: true },
    select: { id: true, nome: true, nomeFantasia: true },
    orderBy: { nome: "asc" },
  });
  return todos.filter((x) => {
    const nome = normalizar(`${x.nome} ${x.nomeFantasia ?? ""}`);
    return palavras.every((w) => nome.includes(w));
  });
}

// ---------- respostas com dados ----------

async function vendasDoPeriodo(db: ScopedDb, user: User, p: string): Promise<Resposta> {
  const tudo = can(user, "vendas");
  if (!tudo && !can(user, "pdv")) return SEM_PERMISSAO;

  const ontem = diaISO(new Date(Date.now() - 24 * 60 * 60 * 1000));
  let de = inicioDoDia();
  let ate = fimDoDia();
  let nome = "Hoje";
  if (/\bontem\b/.test(p)) {
    de = inicioDoDia(ontem);
    ate = fimDoDia(ontem);
    nome = "Ontem";
  } else if (/\bsemana\b/.test(p)) {
    de = inicioDoDia(diaISO(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000)));
    nome = "Nos últimos 7 dias";
  } else if (/\bmes\b/.test(p)) {
    de = inicioDoDia(mesAtualISO().de);
    nome = "Neste mês";
  }
  // faturamento além do dia é indicador gerencial: só o admin vê (igual ao Início)
  if (tudo && user.role !== "ADMIN" && /\b(semana|mes)\b/.test(p)) return SEM_PERMISSAO;

  const [v, os] = await Promise.all([
    db.sale.aggregate({
      _sum: { total: true },
      _count: true,
      where: {
        status: "FINALIZADA",
        finalizadaEm: { gte: de, lte: ate },
        ...(tudo ? {} : { operadorId: user.id }),
      },
    }),
    tudo && can(user, "ordens_servico")
      ? db.serviceOrder.aggregate({
          _sum: { total: true },
          _count: true,
          where: {
            status: { in: ["CONCLUIDA", "ENTREGUE"] },
            concluidaEm: { gte: de, lte: ate },
          },
        })
      : null,
  ]);
  const total = v._sum.total ?? 0;
  let texto = tudo
    ? `${nome}: ${v._count} venda(s), total de ${money(total)}.`
    : `${nome}: você fez ${v._count} venda(s), total de ${money(total)}.`;
  if (os && os._count > 0)
    texto += ` Mais ${os._count} OS concluída(s), ${money(os._sum.total)}. Somando: ${money(total + (os._sum.total ?? 0))}.`;
  return { texto, link: { href: "/vendas", label: "Ver vendas" } };
}

async function situacaoCaixa(db: ScopedDb, user: User): Promise<Resposta> {
  if (!can(user, "vendas")) return SEM_PERMISSAO;
  const link = { href: "/caixa", label: "Abrir o caixa" };
  const s = await getOpenCashSession(db);
  if (!s) return { texto: "O caixa está fechado.", link };
  const r = await resumoSessaoCaixa(db, s);
  return {
    texto:
      `O caixa está aberto desde ${dateTime(s.abertoEm)}` +
      `${s.operador?.nome ? `, por ${s.operador.nome}` : ""}. ` +
      `Esperado na gaveta: ${money(r.esperado)}. Resultado do turno: ${money(r.resultado)}.`,
    link,
  };
}

async function quemDeve(db: ScopedDb, user: User, pergunta: string): Promise<Resposta> {
  if (!can(user, "financeiro") && !can(user, "financeiro_caixa")) return SEM_PERMISSAO;
  const termo = termoDaPergunta(pergunta);
  const pessoas = termo ? await acharPessoas(db, termo) : null;
  if (pessoas && pessoas.length === 0)
    return { texto: `Não achei nenhum cliente com o nome “${termo}”.` };

  const titulos = await db.financialEntry.findMany({
    where: {
      tipo: "RECEBER",
      status: EM_ABERTO,
      // por nome: tudo que a pessoa deve; sem nome: só o crediário (igual ao Início)
      ...(pessoas ? { partnerId: { in: pessoas.map((x) => x.id) } } : { OR: FILTRO_CREDIARIO }),
    },
    select: {
      valor: true,
      valorPago: true,
      vencimento: true,
      partnerId: true,
      partner: { select: { nome: true } },
    },
  });
  if (titulos.length === 0)
    return {
      texto: pessoas
        ? `${pessoas.length === 1 ? pessoas[0].nome : `“${termo}”`} não deve nada.`
        : "Ninguém está devendo no crediário.",
    };

  const hoje = inicioDoDia();
  const porCliente = new Map<string, { nome: string; total: number; vencido: number }>();
  for (const t of titulos) {
    const k = t.partnerId ?? "-";
    const c = porCliente.get(k) ?? { nome: t.partner?.nome ?? "Sem cliente", total: 0, vencido: 0 };
    const saldo = t.valor - t.valorPago;
    c.total += saldo;
    if (t.vencimento < hoje) c.vencido += saldo;
    porCliente.set(k, c);
  }
  const lista = [...porCliente.values()].sort((a, b) => b.total - a.total);
  const total = lista.reduce((s, c) => s + c.total, 0);
  return {
    texto:
      `${lista.length} cliente(s) devendo, total de ${money(total)}.` +
      (lista.length > 8 ? " Os 8 maiores:" : ""),
    itens: lista.slice(0, 8).map((c) => ({
      titulo: c.nome,
      detalhe: money(c.total) + (c.vencido > 0.009 ? ` (${money(c.vencido)} vencido)` : ""),
    })),
    link: {
      href: termo
        ? `/financeiro/titulos?q=${encodeURIComponent(termo)}`
        : "/financeiro/titulos?f=crediario",
      label: "Ver no financeiro",
    },
  };
}

async function contasAPagar(db: ScopedDb, user: User): Promise<Resposta> {
  if (!can(user, "financeiro")) return SEM_PERMISSAO;
  const hoje = inicioDoDia();
  const em7 = fimDoDia(diaISO(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)));
  const contas = await db.financialEntry.findMany({
    where: { tipo: "PAGAR", status: EM_ABERTO, vencimento: { lte: em7 } },
    select: { id: true, descricao: true, valor: true, valorPago: true, vencimento: true },
    orderBy: { vencimento: "asc" },
  });
  const link = { href: "/financeiro/titulos?tipo=PAGAR", label: "Ver contas a pagar" };
  if (contas.length === 0)
    return { texto: "Nenhuma conta vencida nem para vencer nos próximos 7 dias.", link };
  const total = contas.reduce((s, c) => s + c.valor - c.valorPago, 0);
  return {
    texto:
      `${contas.length} conta(s) vencida(s) ou para vencer em 7 dias, total de ${money(total)}.` +
      (contas.length > 8 ? " As 8 primeiras:" : ""),
    itens: contas.slice(0, 8).map((c) => ({
      titulo: c.descricao,
      detalhe: `${money(c.valor - c.valorPago)} · ${c.vencimento < hoje ? "venceu" : "vence"} ${date(c.vencimento)}`,
      href: `/financeiro/titulos/${c.id}`,
    })),
    link,
  };
}

async function estoqueBaixo(db: ScopedDb, user: User): Promise<Resposta> {
  if (!can(user, "produtos")) return SEM_PERMISSAO;
  const where = { ativo: true, estoque: { lte: db.product.fields.estoqueMinimo } };
  const [total, zerados, itens] = await Promise.all([
    db.product.count({ where }),
    db.product.count({ where: { ativo: true, estoque: { lte: 0 } } }),
    db.product.findMany({
      where,
      orderBy: [{ estoque: "asc" }, { nome: "asc" }],
      take: 8,
      select: { id: true, nome: true, estoque: true, estoqueMinimo: true },
    }),
  ]);
  if (total === 0 && zerados === 0) return { texto: "Nenhuma peça abaixo do estoque mínimo." };
  return {
    texto: `${zerados} peça(s) sem estoque e ${total} no mínimo ou abaixo dele.`,
    itens: itens.map((x) => ({
      titulo: x.nome,
      detalhe: `tem ${num(x.estoque)} · mínimo ${num(x.estoqueMinimo)}`,
      href: `/produtos/${x.id}`,
    })),
    link: can(user, "relatorios")
      ? { href: "/relatorios/estoque", label: "Ver relatório de estoque" }
      : { href: "/produtos", label: "Ver produtos" },
  };
}

const STATUS_OS: Record<string, string> = {
  ORCAMENTO: "orçamento",
  APROVADA: "aprovada",
  EM_EXECUCAO: "em execução",
  CONCLUIDA: "concluída",
  ENTREGUE: "entregue",
  CANCELADA: "cancelada",
};

async function ordens(db: ScopedDb, user: User, p: string): Promise<Resposta> {
  if (!can(user, "ordens_servico")) return SEM_PERMISSAO;
  const numero = /\b(\d{1,9})\b/.exec(p)?.[1];
  const where = numero
    ? { numero: Number(numero) }
    : { status: { in: ["ORCAMENTO", "APROVADA", "EM_EXECUCAO"] } };
  const [total, lista] = await Promise.all([
    db.serviceOrder.count({ where }),
    db.serviceOrder.findMany({
      where,
      orderBy: { numero: "desc" },
      take: 8,
      include: { partner: true, vehicle: true },
    }),
  ]);
  if (total === 0)
    return { texto: numero ? `Não achei a OS nº ${numero}.` : "Nenhuma OS em aberto." };
  return {
    texto: numero
      ? `OS nº ${numero}:`
      : `${total} OS em aberto.${total > 8 ? " As 8 mais recentes:" : ""}`,
    itens: lista.map((o) => ({
      titulo: `nº ${o.numero} · ${o.partner?.nome ?? "Sem cliente"}`,
      detalhe: [STATUS_OS[o.status] ?? o.status, o.vehicle?.modelo, o.vehicle?.placa, money(o.total)]
        .filter(Boolean)
        .join(" · "),
      href: `/ordens-servico/${o.id}`,
    })),
    link: { href: "/ordens-servico", label: "Ver ordens de serviço" },
  };
}

async function maisVendidas(db: ScopedDb, user: User): Promise<Resposta> {
  if (!can(user, "relatorios")) return SEM_PERMISSAO;
  const top = await db.saleItem.groupBy({
    by: ["productId"],
    where: {
      tipo: "PECA",
      productId: { not: null },
      sale: { status: "FINALIZADA", finalizadaEm: { gte: inicioDoDia(mesAtualISO().de) } },
    },
    _sum: { quantidade: true, total: true },
    orderBy: { _sum: { quantidade: "desc" } },
    take: 8,
  });
  if (top.length === 0) return { texto: "Ainda não há peças vendidas neste mês." };
  const prods = await db.product.findMany({
    where: { id: { in: top.map((t) => t.productId as string) } },
    select: { id: true, nome: true },
  });
  const nomes = new Map(prods.map((x) => [x.id, x.nome]));
  return {
    texto: "Peças mais vendidas no balcão neste mês:",
    itens: top.map((t) => ({
      titulo: nomes.get(t.productId as string) ?? "Produto",
      detalhe: `${num(t._sum.quantidade)} vendida(s) · ${money(t._sum.total)}`,
    })),
    link: { href: "/relatorios/curva-abc", label: "Ver curva ABC" },
  };
}

async function contato(db: ScopedDb, user: User, pergunta: string): Promise<Resposta> {
  if (!can(user, "parceiros")) return SEM_PERMISSAO;
  const termo = termoDaPergunta(pergunta);
  if (!termo) return { texto: "De quem? Escreva, por exemplo: “telefone do João”." };
  const achados = await acharPessoas(db, termo);
  if (achados.length === 0) return { texto: `Não achei nenhum cadastro com “${termo}”.` };
  const lista = await db.partner.findMany({
    where: { id: { in: achados.slice(0, 6).map((x) => x.id) } },
    orderBy: { nome: "asc" },
  });
  return {
    texto: `${achados.length} cadastro(s) com “${termo}”:`,
    itens: lista.map((c) => ({
      titulo: c.nome,
      detalhe:
        [c.celular, c.telefone, c.cpfCnpj ? formatCpfCnpj(c.cpfCnpj) : null]
          .filter(Boolean)
          .join(" · ") || "sem telefone cadastrado",
      href: `/parceiros/${c.id}`,
    })),
  };
}

async function idsSemAcento(db: ScopedDb, termo: string): Promise<string[]> {
  const palavras = normalizar(termo).split(" ").filter(Boolean);
  if (palavras.length === 0) return [];
  const todos = await db.product.findMany({
    where: { ativo: true },
    select: { id: true, nome: true, marca: true },
  });
  return todos
    .filter((x) => {
      const nome = normalizar(`${x.nome} ${x.marca ?? ""}`);
      return palavras.every((w) => nome.includes(w));
    })
    .slice(0, 200)
    .map((x) => x.id);
}

async function procurarPeca(db: ScopedDb, user: User, pergunta: string): Promise<Resposta | null> {
  const termo = termoDaPergunta(pergunta);
  if (termo.length < 2) return null;
  if (!["produtos", "vendas", "pdv", "ordens_servico"].some((k) => can(user, k)))
    return SEM_PERMISSAO;
  const tentativas: { t: string; where: object }[] = variacoes(termo).map((t) => ({
    t,
    where: buscaPorPalavras(t, ["nome", "sku", "codigoBarras", "marca"]),
  }));
  for (let i = 0; i <= tentativas.length; i++) {
    // última tentativa: o banco diferencia "oleo" de "Óleo"; compara sem acento
    const { t, where } = tentativas[i] ?? {
      t: termo,
      where: { id: { in: await idsSemAcento(db, tentativas[tentativas.length - 1].t) } },
    };
    const achados = await db.product.findMany({
      where: { ativo: true, ...where },
      orderBy: { nome: "asc" },
      take: 200,
      select: {
        id: true, nome: true, sku: true, codigoBarras: true,
        precoVenda: true, estoque: true, localizacao: true,
      },
    });
    if (achados.length === 0) continue;
    const nota = (x: (typeof achados)[number]) =>
      relevancia(t, { nome: x.nome, codigos: [x.sku, x.codigoBarras] });
    const podeAbrir = can(user, "produtos");
    return {
      texto:
        `Achei ${achados.length === 200 ? "mais de 200" : achados.length} peça(s) com “${t}”` +
        (achados.length > 6 ? ". As 6 mais parecidas:" : ":"),
      itens: achados
        .sort((a, b) => nota(b) - nota(a))
        .slice(0, 6)
        .map((x) => ({
          titulo: x.nome,
          detalhe: [
            money(x.precoVenda),
            x.estoque > 0 ? `tem ${num(x.estoque)}` : "sem estoque",
            x.localizacao ? `local: ${x.localizacao}` : null,
          ]
            .filter(Boolean)
            .join(" · "),
          href: podeAbrir ? `/produtos/${x.id}` : undefined,
        })),
      // na última tentativa a tela Produtos não acharia (lá o acento conta)
      link: podeAbrir && i < tentativas.length
        ? { href: `/produtos?q=${encodeURIComponent(t)}`, label: "Ver todas" }
        : undefined,
    };
  }
  return null;
}

// ---------- entrada ----------

export async function responder(db: ScopedDb, user: User, pergunta: string): Promise<Resposta> {
  const p = normalizar(pergunta);
  const tem = (r: RegExp) => r.test(p);

  // "como faço...", "onde eu cadastro...": passo a passo
  if (tem(/^(como|onde|aonde)\b|\bcomo (eu )?(faz|faco|fazer|que)\b|passo a passo|\bensina/)) {
    const g = responderGuia(user, p);
    if (g) return g;
  }
  if (tem(/\bmais vend/)) return maisVendidas(db, user);
  if (tem(/\ba pagar\b|\bdevo\b|\bboletos?\b|contas? (vencid|para vencer|de hoje)/))
    return contasAPagar(db, user);
  if (tem(/\b(deve|devem|devendo|devedor|devedores|fiado|crediario|a receber)\b/))
    return quemDeve(db, user, pergunta);
  if (tem(/\b(telefone|celular|contato|whatsapp)\b/)) return contato(db, user, pergunta);
  if (tem(/(estoque (baixo|minimo|acabando|zerado)|sem estoque|acabando|(falta|faltando|acabou).*(peca|produto|estoque)|(peca|produto)s?.*(falta|acab)|o que (esta )?falta)/))
    return estoqueBaixo(db, user);
  if (tem(/caixa.*\b(aberto|fechado)\b|\b(aberto|fechado)\b.*caixa|\b(quanto|saldo|resultado|situacao)\b.*caixa/))
    return situacaoCaixa(db, user);
  if (tem(/\b(vendi|vendeu|vendemos|vendas|vendido|vendidos|faturei|faturou|faturamos|faturamento)\b/))
    return vendasDoPeriodo(db, user, p);
  if (tem(/\bos (n |no |numero )?\d+\b|\bos (em )?abert[ao]s?\b|\b(quantas|minhas|ver) os\b|^os$|orde(m|ns) de servicos?/) && !tem(/\b(nova|abrir|fazer|criar)\b/))
    return ordens(db, user, p);

  // sem "como": "cadastrar cliente", "fechar caixa", "trocar senha"
  const g = responderGuia(user, p);
  if (g) return g;

  // não é nada acima: procura como nome de peça
  const peca = await procurarPeca(db, user, pergunta);
  if (peca) return peca;
  return {
    texto:
      "Não entendi ou não achei nada com isso. Tente o nome de uma peça (“vela biz”), " +
      "“quanto vendi hoje”, “quem está devendo” ou “como faço uma OS”.",
  };
}
