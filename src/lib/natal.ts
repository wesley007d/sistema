import { hojeISO } from "@/lib/fuso";

/** Época dos enfeites de Natal (loja do painel): de 1º de dezembro a 6 de janeiro (Dia de Reis). */
export function epocaDeNatal(hoje: string = hojeISO()): boolean {
  const [, mes, dia] = hoje.split("-").map(Number);
  return mes === 12 || (mes === 1 && dia <= 6);
}
