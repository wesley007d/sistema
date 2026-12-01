import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Compara um segredo recebido com o esperado em tempo constante (não deixa
 * descobrir o segredo letra a letra medindo o tempo de resposta). Sem segredo
 * configurado, sempre nega.
 */
export function segredoConfere(
  recebido: string | null | undefined,
  esperado: string | null | undefined,
): boolean {
  if (!esperado || !recebido) return false;
  // hash dos dois: timingSafeEqual exige o mesmo tamanho
  const a = createHash("sha256").update(recebido).digest();
  const b = createHash("sha256").update(esperado).digest();
  return timingSafeEqual(a, b);
}
