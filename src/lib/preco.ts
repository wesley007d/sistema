const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Porcentagem de lucro SOBRE O CUSTO, sem limite (regra da loja desde
 * 28/12/2026; antes era margem sobre o preço de venda).
 * venda = custo × (1 + %); ex.: custo 10,00 com 40% → 14,00; com 200% → 30,00.
 */
export function vendaPorLucro(custo: number, pct: number): number {
  return r2(custo * (1 + pct / 100));
}

/** Porcentagem de lucro sobre o custo que um preço de venda dá. */
export function lucroPctDe(custo: number, venda: number): number {
  if (!(custo > 0)) return NaN;
  return r2((venda / custo - 1) * 100);
}
