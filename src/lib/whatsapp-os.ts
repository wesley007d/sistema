import { money } from "@/lib/format";

// Sem emojis: no WhatsApp da loja eles apareciam como símbolo quebrado.

/**
 * Mensagem curta para o cliente com o link da OS completa — o link abre a OS
 * igual à impressão (cabeçalho da loja, cliente, veículo, peças, serviços).
 */
export function mensagemOS(os: {
  numero: number;
  status: string;
  total: number;
  clienteNome?: string | null;
  veiculo?: string | null;
  loja?: string | null;
  telefoneLoja?: string | null;
  link: string;
}): string {
  const titulo = os.status === "ORCAMENTO" ? "Orçamento" : "Ordem de Serviço";
  const nome = os.clienteNome?.trim().split(/\s+/)[0];

  const l: string[] = [];
  if (os.loja?.trim()) l.push(`*${os.loja.trim().toUpperCase()}*`);
  l.push(`${nome ? `Olá, ${nome}! ` : ""}Segue a sua ${titulo.toLowerCase()} nº ${os.numero}.`);
  if (os.veiculo?.trim()) l.push(`Veículo: ${os.veiculo.trim()}`);
  l.push(`*Total: ${money(os.total)}*`);
  l.push("");
  l.push(`Ver a ${titulo.toLowerCase()} completa:`);
  l.push(os.link);
  if (os.telefoneLoja?.trim()) {
    l.push("");
    l.push(`Contato: ${os.telefoneLoja.trim()}`);
  }
  // money() usa espaço não separável depois do "R$"
  return l.join("\n").replace(/ /g, " ");
}
