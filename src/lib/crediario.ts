import { str } from "@/lib/format";

export const FORMA_LABEL: Record<string, string> = {
  DINHEIRO: "Dinheiro",
  PIX: "Pix",
  DEBITO: "Cartão débito",
  CREDITO: "Cartão crédito",
  CREDIARIO: "Crediário",
};

/**
 * Data em que o cliente paga o crediário (campo `vencimentoCrediario`,
 * yyyy-mm-dd). Obrigatória quando a venda tem crediário; vira o vencimento do
 * título a receber. Sem crediário → hoje (venda à vista).
 */
export function vencimentoDoTitulo(formData: FormData, crediario: number): Date {
  if (crediario <= 0.001) return new Date();
  const raw = str(formData.get("vencimentoCrediario")).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) throw new Error("Informe a data em que o cliente vai pagar o crediário.");
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  if (Number.isNaN(d.getTime()) || d.getMonth() !== Number(m[2]) - 1)
    throw new Error("Data do crediário inválida.");
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  // folga de 1 dia por causa de fuso entre navegador e servidor
  if (d.getTime() < hoje.getTime() - 86_400_000)
    throw new Error("A data do crediário não pode ser no passado.");
  return d;
}
