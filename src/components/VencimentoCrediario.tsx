"use client";

import { useState } from "react";

function isoLocal(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Data em que o cliente vai pagar o crediário. Só aparece quando a venda tem
 * pagamento em crediário; vai no form como `vencimentoCrediario` (yyyy-mm-dd).
 * A assinatura do cliente é a punho, no cupom impresso.
 */
export function VencimentoCrediario({
  valor,
  papel = "o cupom",
}: {
  valor: number;
  papel?: "o cupom" | "a OS";
}) {
  const [data, setData] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return isoLocal(d);
  });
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
      <p className="text-xs">
        ✍ Imprima {papel}: sai com o termo do crediário e o espaço para o
        cliente <strong>assinar a punho</strong>.
      </p>
    </div>
  );
}
