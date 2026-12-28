import type { CompraProduto } from "@/lib/compras-produto";
import { dateTime, money, num } from "@/lib/format";

const dia = (d: Date) => dateTime(d).split(",")[0];
const quem = (c: CompraProduto) => c.fornecedor ?? "fornecedor não informado";

/** Preço antigo de compra + de quem comprou, abaixo dos preços do produto. */
export function ComprasAnteriores({ compras }: { compras: CompraProduto[] }) {
  const anterior = compras[1];
  return (
    <div className="mt-5 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Últimas compras</h3>
      {compras.length === 0 ? (
        <p className="mt-1 text-xs text-muted">Nenhuma compra registrada desta peça.</p>
      ) : (
        <>
          <p className="mt-1 text-sm">
            {anterior ? (
              <>
                Preço antigo de compra: <b>{money(anterior.custo)}</b>{" "}
                <span className="text-muted">
                  · {quem(anterior)} · {dia(anterior.data)}
                </span>
              </>
            ) : (
              <span className="text-muted">
                Só há uma compra registrada; o preço antigo aparece a partir da segunda.
              </span>
            )}
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th">Data</th>
                  <th className="th">Fornecedor</th>
                  <th className="th text-right">Qtd</th>
                  <th className="th text-right">Preço de compra</th>
                </tr>
              </thead>
              <tbody>
                {compras.map((c, i) => (
                  <tr key={c.id}>
                    <td className="td whitespace-nowrap">{dia(c.data)}</td>
                    <td className={`td ${c.fornecedor ? "" : "text-muted"}`}>{quem(c)}</td>
                    <td className="td text-right">{num(c.quantidade)}</td>
                    <td className="td whitespace-nowrap text-right font-medium">
                      {money(c.custo)}
                      {i === 0 && (
                        <span className="ml-1 text-xs font-normal text-muted">(última)</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
