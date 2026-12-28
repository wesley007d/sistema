"use client";

import { useState } from "react";
import { lucroPctDe, vendaPorLucro } from "@/lib/preco";
function num(s: string): number {
  const n = Number(String(s).replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Custo × Lucro (%) ⇄ Preço de venda, recalculado ao digitar.
 * Porcentagem sobre o custo, sem limite — ver `@/lib/preco`.
 * Os três são campos reais do formulário (precoCusto, margemLucro, precoVenda);
 * a margem é só um auxílio de cálculo — o que se salva é custo e venda.
 * `readOnly` = só exibe (usado quando o usuário não é admin: preço é bloqueado).
 */
export function PrecoCalculator({
  custo,
  venda,
  readOnly = false,
}: {
  custo?: number | null;
  venda?: number | null;
  readOnly?: boolean;
}) {
  const temValores = !!custo && custo > 0 && !!venda && venda > 0;
  const [custoStr, setCusto] = useState(custo ? String(custo) : "");
  const [vendaStr, setVenda] = useState(venda ? String(venda) : "");
  const [margemStr, setMargem] = useState(
    temValores ? String(lucroPctDe(custo!, venda!)) : "",
  );

  function aoMudarCusto(v: string) {
    setCusto(v);
    const c = num(v);
    const m = num(margemStr);
    if (Number.isFinite(c) && Number.isFinite(m)) {
      setVenda(String(vendaPorLucro(c, m)));
    }
  }
  function aoMudarMargem(v: string) {
    setMargem(v);
    const c = num(custoStr);
    const m = num(v);
    if (Number.isFinite(c) && Number.isFinite(m)) {
      setVenda(String(vendaPorLucro(c, m)));
    }
  }
  function aoMudarVenda(v: string) {
    setVenda(v);
    const c = num(custoStr);
    const p = num(v);
    if (Number.isFinite(c) && c > 0 && Number.isFinite(p) && p > 0) {
      setMargem(String(lucroPctDe(c, p)));
    }
  }

  const cls = `input ${readOnly ? "bg-surface-2 text-muted" : ""}`;
  // lucro em R$ por unidade (venda − custo), só quando os dois estão preenchidos
  const lucro =
    custoStr.trim() && vendaStr.trim() ? num(vendaStr) - num(custoStr) : NaN;

  return (
    <>
      <div>
        <label className="label" htmlFor="precoCusto">
          Preço de custo
        </label>
        <input
          id="precoCusto"
          name="precoCusto"
          type="number"
          step="0.01"
          min="0"
          placeholder="0,00"
          value={custoStr}
          readOnly={readOnly}
          onChange={(e) => aoMudarCusto(e.target.value)}
          className={cls}
        />
      </div>
      <div>
        <label className="label" htmlFor="margemLucro">
          Lucro (%)
        </label>
        <input
          id="margemLucro"
          name="margemLucro"
          type="number"
          step="any"
          placeholder="ex.: 40"
          value={margemStr}
          readOnly={readOnly}
          onChange={(e) => aoMudarMargem(e.target.value)}
          className={cls}
        />
        {!readOnly && (
          <p className="mt-1 text-xs text-muted">
            Lucro em cima do custo (ex.: custo R$ 10 com 40% vende a R$ 14; com 200%, a R$ 30).
          </p>
        )}
      </div>
      <div>
        <label className="label" htmlFor="precoVenda">
          Preço de venda
        </label>
        <input
          id="precoVenda"
          name="precoVenda"
          type="number"
          step="0.01"
          min="0"
          placeholder="0,00"
          value={vendaStr}
          readOnly={readOnly}
          onChange={(e) => aoMudarVenda(e.target.value)}
          className={cls}
        />
        {Number.isFinite(lucro) && (
          <p
            className={`mt-1 text-sm font-medium ${lucro < 0 ? "text-red-600" : "text-green-700"}`}
          >
            {lucro < 0 ? "Prejuízo" : "Lucro"}:{" "}
            {Math.abs(lucro).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por
            unidade
          </p>
        )}
        {readOnly && (
          <p className="mt-1 text-xs text-muted">
            Somente o administrador geral altera preços.
          </p>
        )}
      </div>
    </>
  );
}
