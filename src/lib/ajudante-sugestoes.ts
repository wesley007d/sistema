/** Perguntas prontas que aparecem como botões, conforme o acesso do usuário. */
export function sugestoes(allowed: string[]): string[] {
  const s = new Set(allowed);
  return [
    (s.has("vendas") || s.has("pdv")) && "Quanto vendi hoje?",
    s.has("vendas") && "O caixa está aberto?",
    (s.has("financeiro") || s.has("financeiro_caixa")) && "Quem está devendo?",
    s.has("financeiro") && "Contas a pagar",
    s.has("produtos") && "O que está acabando no estoque?",
    s.has("ordens_servico") && "OS em aberto",
    s.has("relatorios") && "Peças mais vendidas",
    (s.has("vendas") || s.has("pdv")) && "Como faço um orçamento?",
    s.has("ordens_servico") && "Como faço uma OS?",
  ].filter((x): x is string => !!x);
}
