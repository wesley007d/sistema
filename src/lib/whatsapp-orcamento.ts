import { money, date } from "@/lib/format";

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
  total: number;
}

export function mensagemOrcamento(o: {
  numero: number;
  createdAt: Date;
  subtotal: number;
  desconto: number;
  acrescimo: number;
  total: number;
  clienteNome?: string | null;
  empresaNome?: string | null;
  empresaTelefone?: string | null;
  items: ItemOrcamento[];
}): string {
  const linhas: string[] = [];
  linhas.push(
    `*Orçamento nº ${o.numero}*${o.empresaNome ? ` - ${o.empresaNome}` : ""}`,
  );
  linhas.push(`Data: ${date(o.createdAt)}`);
  if (o.clienteNome) linhas.push(`Cliente: ${o.clienteNome}`);
  linhas.push("");
  for (const it of o.items) {
    linhas.push(`${it.quantidade}x ${it.descricao} - ${money(it.total)}`);
  }
  linhas.push("");
  if (o.desconto > 0.001 || o.acrescimo > 0.001) {
    linhas.push(`Subtotal: ${money(o.subtotal)}`);
    if (o.desconto > 0.001) linhas.push(`Desconto: - ${money(o.desconto)}`);
    if (o.acrescimo > 0.001) linhas.push(`Acréscimo: ${money(o.acrescimo)}`);
  }
  linhas.push(`*Total: ${money(o.total)}*`);
  linhas.push("");
  linhas.push("Orçamento válido por 7 dias.");
  if (o.empresaTelefone) linhas.push(`Dúvidas: ${o.empresaTelefone}`);
  // money() usa espaço não separável depois do "R$"; no WhatsApp fica igual,
  // mas o espaço comum evita caractere estranho em teclado/cópia.
  return linhas.join("\n").replace(/ /g, " ");
}

export function linkWhatsapp(texto: string, numero: string | null): string {
  const base = numero ? `https://wa.me/${numero}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(texto)}`;
}
