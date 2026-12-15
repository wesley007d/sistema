// Busca por texto livre: ignora maiúsculas/minúsculas (no Postgres o
// `contains` padrão diferencia) e aceita as palavras em qualquer ordem —
// "kit rel bros" acha "Z-KIT REL BROS 150 03/15". Cada palavra precisa
// aparecer em pelo menos um dos campos.
export function buscaPorPalavras<C extends string>(termo: string, campos: C[]) {
  const palavras = termo.trim().split(/\s+/).filter(Boolean).slice(0, 8);
  return {
    AND: palavras.map((p) => ({
      OR: campos.map((c) => ({
        [c]: { contains: p, mode: "insensitive" as const },
      })) as { [K in C]?: { contains: string; mode: "insensitive" } }[],
    })),
  };
}

const norm = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Nota de relevância para ordenar o resultado (maior = mais parecido).
 * "kit motor" deve trazer primeiro "Z-KIT MOTOR ..." e não as juntas da marca
 * VEDAMOTORS, que só batem porque "motor" está na marca.
 * Os cadastros importados começam com "Z-" — o prefixo é ignorado.
 */
export function relevancia(
  termo: string,
  item: { nome: string; codigos?: (string | null | undefined)[] },
): number {
  const t = norm(termo);
  if (!t) return 0;
  const palavras = t.split(" ");
  const nome = norm(item.nome).replace(/^z /, "");
  const tokens = nome.split(" ");

  let nota = 0;
  if ((item.codigos ?? []).some((c) => norm(c) === t)) nota += 1000; // código/barras exato
  if (nome === t) nota += 500;
  else if (nome.startsWith(t)) nota += 400; // começa com a frase
  else if (` ${nome} `.includes(` ${t} `)) nota += 300; // frase inteira no nome
  else if (nome.includes(t)) nota += 200;

  for (const p of palavras) {
    if (tokens.includes(p)) nota += 30; // palavra inteira no nome
    else if (tokens.some((x) => x.startsWith(p))) nota += 20; // começo de palavra
    else if (nome.includes(p)) nota += 10; // pedaço de palavra
    // só bateu na marca/código: não soma
  }
  if (tokens[0]?.startsWith(palavras[0])) nota += 15; // 1ª palavra igual
  return nota;
}
