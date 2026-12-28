import type { CompraProduto } from "@/lib/compras-produto";
import { dateTime, money, num } from "@/lib/format";

const dia = (d: Date) => dateTime(d).split(",")[0];
const quem = (c: CompraProduto) => c.fornecedor ?? "fornecedor não informado";

function Linha({ rotulo, compra }: { rotulo: string; compra: CompraProduto }) {
  return (
    <tr className="align-baseline">
      <td className="whitespace-nowrap py-0.5 pr-3">{rotulo}</td>
      <td className="whitespace-nowrap py-0.5 pr-4 text-right font-bold tabular-nums">
        {money(compra.custo)}
      </td>
      <td className="py-0.5 pr-4 text-muted">{quem(compra)}</td>
      <td className="whitespace-nowrap py-0.5 text-right tabular-nums text-muted">
        {dia(compra.data)}
      </td>
    </tr>
  );
}

/**
 * Última compra e preço antigo, em duas linhas, abaixo dos preços do produto.
 * As compras mais velhas ficam recolhidas em "ver histórico".
 */
export function ComprasAnteriores({ compras }: { compras: CompraProduto[] }) {
  const [ultima, anterior] = compras;
  if (!ultima) return null;
  const variacao = anterior ? (ultima.custo / anterior.custo - 1) * 100 : 0;
  const pct = Math.abs(variacao).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

  return (
    <div className="mt-5 space-y-1 border-t border-border pt-4 text-sm">
      <table>
        <tbody>
          <Linha rotulo="Última compra" compra={ultima} />
          {anterior && <Linha rotulo="Preço antigo" compra={anterior} />}
        </tbody>
      </table>
      {pct !== "0" && (
        <p className={`text-xs font-medium ${variacao > 0 ? "text-red-600" : "text-green-700"}`}>
          {variacao > 0 ? "▲ subiu" : "▼ baixou"} {pct}% desde a compra anterior
        </p>
      )}
      {compras.length > 2 && (
        <details>
          <summary className="cursor-pointer text-xs text-primary">
            ver histórico ({compras.length} compras)
          </summary>
          <div className="mt-2 max-h-56 overflow-auto">
            <table className="w-full text-xs">
              <tbody>
                {compras.map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0">
                    <td className="whitespace-nowrap py-1.5 pr-3">{dia(c.data)}</td>
                    <td className={`py-1.5 pr-3 ${c.fornecedor ? "" : "text-muted"}`}>
                      {quem(c)}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3 text-right">
                      {num(c.quantidade)}
                    </td>
                    <td className="whitespace-nowrap py-1.5 text-right font-medium">
                      {money(c.custo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
