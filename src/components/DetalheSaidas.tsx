import { money, date } from "@/lib/format";
import { classeMovimento } from "@/lib/movimento-caixa";

interface Saida {
  id: string;
  data: Date;
  tipo: string;
  valor: number;
  origem: string;
  categoria: string | null;
  descricao: string;
  cancelado: boolean;
}

/** Cada saída do caixa, agrupada por tipo (sangria ou categoria da despesa). */
export function DetalheSaidas({ movs, titulo }: { movs: Saida[]; titulo: string }) {
  const grupos = new Map<string, { nome: string; total: number; itens: Saida[] }>();
  let total = 0;
  for (const m of movs) {
    const classe = classeMovimento(m);
    if (m.cancelado || (classe !== "SAIDA" && classe !== "SANGRIA")) continue;
    const nome =
      classe === "SANGRIA"
        ? "Sangria (retirada do caixa)"
        : m.categoria?.trim() || "Despesa sem categoria";
    const chave = nome.toLowerCase();
    const g = grupos.get(chave) ?? { nome, total: 0, itens: [] };
    g.total += m.valor;
    g.itens.push(m);
    grupos.set(chave, g);
    total += m.valor;
  }
  const lista = [...grupos.values()].sort((a, b) => b.total - a.total);

  return (
    <section className="card mt-4">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="font-semibold">{titulo}</h2>
        <span className="font-bold text-red-600">{money(total)}</span>
      </header>
      {lista.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted">Nenhuma saída.</p>
      ) : (
        <div className="divide-y divide-border text-sm">
          {lista.map((g) => (
            <details key={g.nome} open={g.itens.length <= 10} className="px-4 py-2">
              <summary className="cursor-pointer">
                <span className="inline-flex w-[calc(100%-1.25rem)] justify-between gap-3 font-medium">
                  <span>
                    {g.nome} <span className="text-xs text-muted">({g.itens.length})</span>
                  </span>
                  <span>{money(g.total)}</span>
                </span>
              </summary>
              <ul className="mt-1 pl-5">
                {[...g.itens]
                  .sort((a, b) => b.data.getTime() - a.data.getTime())
                  .map((m) => (
                    <li key={m.id} className="flex justify-between gap-3 py-1 text-muted">
                      <span>
                        {date(m.data)} · {m.descricao.replace(/^Baixa: /, "Pago: ")}
                      </span>
                      <span className="whitespace-nowrap text-red-600">{money(m.valor)}</span>
                    </li>
                  ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
