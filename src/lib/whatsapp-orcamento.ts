import { money, date } from "@/lib/format";

/** Validade do orçamento (mesma do cupom impresso). */
export const VALIDADE_ORCAMENTO_DIAS = 7;

/**
 * Número no formato do wa.me (só dígitos, com 55). Aceita o que o balcão
 * digitou no cadastro: "(11) 98765-4321", "11987654321", "+55 11 ...".
 * Sem número válido devolve null — o link abre o WhatsApp para escolher o
 * contato.
 */
export function numeroWhatsapp(
  ...telefones: (string | null | undefined)[]
): string | null {
  for (const t of telefones) {
    let d = (t ?? "").replace(/\D/g, "").replace(/^0+/, "");
    if (d.length === 10 || d.length === 11) d = `55${d}`;
    if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return d;
  }
  return null;
}

interface ItemOrcamento {
  descricao: string;
  quantidade: number;
  precoUnit: number;
  desconto: number;
  total: number;
  tipo: string;
  product?: { marca: string | null } | null;
}

export interface EmpresaOrcamento {
  nomeFantasia?: string | null;
  razaoSocial?: string | null;
  telefone?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  bairro?: string | null;
  municipio?: string | null;
  uf?: string | null;
}

const LINHA = "━━━━━━━━━━━━━━━";

function enderecoDe(e: EmpresaOrcamento): string | null {
  const rua = [e.logradouro, e.numero].filter(Boolean).join(", ");
  const cidade = [e.municipio, e.uf].filter(Boolean).join("/");
  const partes = [rua, e.bairro, cidade].filter((p) => p && p.trim());
  return partes.length ? partes.join(" - ") : null;
}

/** "1" para inteiro, "1,5" para fracionado. */
function qtd(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toLocaleString("pt-BR");
}

/**
 * Texto do orçamento formatado para o WhatsApp (*negrito*, _itálico_).
 * Pensado para ler no celular: uma peça por bloco, total em destaque.
 */
export function mensagemOrcamento(o: {
  numero: number;
  createdAt: Date;
  subtotal: number;
  desconto: number;
  acrescimo: number;
  total: number;
  clienteNome?: string | null;
  empresa?: EmpresaOrcamento | null;
  items: ItemOrcamento[];
}): string {
  const e = o.empresa ?? {};
  const loja = (e.nomeFantasia || e.razaoSocial || "").trim();
  const validade = new Date(
    o.createdAt.getTime() + VALIDADE_ORCAMENTO_DIAS * 86_400_000,
  );
  const cliente =
    o.clienteNome && o.clienteNome.trim().toLowerCase() !== "consumidor"
      ? o.clienteNome.trim()
      : null;

  const l: string[] = [];
  if (loja) l.push(`*${loja.toUpperCase()}*`);
  l.push(`🧾 *Orçamento nº ${o.numero}*`);
  l.push(`📅 ${date(o.createdAt)} · válido até ${date(validade)}`);
  if (cliente) l.push(`👤 ${cliente}`);
  l.push(LINHA);

  o.items.forEach((it, i) => {
    const servico = it.tipo === "SERVICO";
    l.push(`*${i + 1}. ${it.descricao}*${servico ? " 🔧" : ""}`);
    const marca = it.product?.marca?.trim();
    if (marca) l.push(`   Marca: _${marca}_`);
    const conta = `${qtd(it.quantidade)} x ${money(it.precoUnit)}`;
    const desc = it.desconto > 0.001 ? ` (desc. ${money(it.desconto)})` : "";
    l.push(`   ${conta}${desc} = *${money(it.total)}*`);
    l.push("");
  });
  if (l[l.length - 1] === "") l.pop();
  l.push(LINHA);

  if (o.desconto > 0.001 || o.acrescimo > 0.001) {
    l.push(`Subtotal: ${money(o.subtotal)}`);
    if (o.desconto > 0.001) l.push(`Desconto: - ${money(o.desconto)}`);
    if (o.acrescimo > 0.001) l.push(`Acréscimo: + ${money(o.acrescimo)}`);
  }
  l.push(`💰 *TOTAL: ${money(o.total)}*`);
  l.push("");
  l.push("✅ Para aprovar, é só responder esta mensagem.");

  const endereco = enderecoDe(e);
  if (e.telefone || endereco) l.push("");
  if (e.telefone) l.push(`📞 ${e.telefone}`);
  if (endereco) l.push(`📍 ${endereco}`);

  // money() usa espaço não separável depois do "R$"; troca pelo comum para
  // não aparecer caractere estranho ao copiar a mensagem.
  return l.join("\n").replace(/ /g, " ");
}

export function linkWhatsapp(texto: string, numero: string | null): string {
  const base = numero ? `https://wa.me/${numero}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(texto)}`;
}
