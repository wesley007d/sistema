"use client";

import { useState } from "react";
import { AssinaturaPad } from "@/components/AssinaturaPad";

function isoLocal(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Data em que o cliente vai pagar o crediário + assinatura opcional dele.
 * Só aparece quando a venda tem pagamento em crediário; vai no form como
 * `vencimentoCrediario` (yyyy-mm-dd) e `assinaturaCrediario` (PNG data URL).
 */
export function VencimentoCrediario({ valor }: { valor: number }) {
  const [data, setData] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return isoLocal(d);
  });
  const [assinar, setAssinar] = useState(false);
  if (valor <= 0.001) return null;
  const hoje = isoLocal(new Date());
  return (
    <div className="mt-3 space-y-3 rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
      <div>
        <label className="mb-1 block text-xs font-medium" htmlFor="vencimentoCrediario">
          Data que o cliente vai pagar o crediário
        </label>
        <input
          id="vencimentoCrediario"
          type="date"
          name="vencimentoCrediario"
          className="input py-1 text-sm"
          min={hoje}
          required
          value={data}
          onChange={(e) => setData(e.target.value)}
        />
      </div>
      {assinar ? (
        <div>
          <div className="mb-1 flex items-center justify-between text-xs font-medium">
            <span>Assinatura do cliente</span>
            <button
              type="button"
              className="text-muted hover:underline"
              onClick={() => setAssinar(false)}
            >
              não assinar
            </button>
          </div>
          <AssinaturaPad name="assinaturaCrediario" altura={130} />
        </div>
      ) : (
        <button
          type="button"
          className="btn-ghost w-full py-1 text-xs"
          onClick={() => setAssinar(true)}
        >
          ✍ Cliente assinar o crediário (opcional)
        </button>
      )}
    </div>
  );
}
