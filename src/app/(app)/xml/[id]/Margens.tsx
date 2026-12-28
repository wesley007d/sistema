"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { money } from "@/lib/format";
import { vendaPorMargem } from "@/lib/preco";
import { FORM_LANCAR } from "./form-lancar";

const Ctx = createContext<{ geral: string; setGeral: (v: string) => void }>({
  geral: "",
  setGeral: () => {},
});

/** Liga a margem geral (no lançamento) à margem de cada item (na tabela). */
export function MargensProvider({ children }: { children: ReactNode }) {
  const [geral, setGeral] = useState("40");
  return <Ctx.Provider value={{ geral, setGeral }}>{children}</Ctx.Provider>;
}

export function MargemGeral() {
  const { geral, setGeral } = useContext(Ctx);
  return (
    <input
      type="number"
      name="margem"
      min={0}
      max={99}
      step="0.01"
      value={geral}
      onChange={(e) => setGeral(e.target.value)}
      className="input max-w-28"
    />
  );
}

/** Margem só deste item; em branco vale a geral. Mostra o preço que vai ficar. */
export function MargemItem({
  itemId,
  descricao,
  custo,
  vendaAtual,
}: {
  itemId: string;
  descricao: string;
  custo: number;
  /** preço de venda atual do produto vinculado */
  vendaAtual: number | null;
}) {
  const { geral } = useContext(Ctx);
  const [propria, setPropria] = useState("");
  const usada = propria.trim() || geral.trim();
  const pct = Number(usada);
  const venda =
    usada && custo > 0 && pct >= 0 && pct <= 99 ? vendaPorMargem(custo, pct) : null;

  return (
    <div className="w-32">
      <span className="flex items-center gap-1">
        <input
          type="number"
          name={`margem_${itemId}`}
          form={FORM_LANCAR}
          min={0}
          max={99}
          step="0.01"
          value={propria}
          placeholder={geral || "—"}
          aria-label={`Margem de ${descricao}`}
          data-margem-item
          onChange={(e) => setPropria(e.target.value)}
          onKeyDown={(e) => {
            // Enter vai para o próximo item em vez de lançar a nota
            if (e.key !== "Enter") return;
            e.preventDefault();
            const campos = [
              ...document.querySelectorAll<HTMLInputElement>("[data-margem-item]"),
            ];
            campos[campos.indexOf(e.currentTarget) + 1]?.focus();
          }}
          className="input input-num py-1"
        />
        <span>%</span>
      </span>
      <span className="mt-1 block text-xs text-muted">
        {venda != null
          ? `venda ${money(venda)}`
          : vendaAtual != null
            ? `mantém ${money(vendaAtual)}`
            : "não muda o preço"}
      </span>
    </div>
  );
}

/** Barra presa no rodapé da tela: lança a nota sem precisar subir a página. */
export function BarraLancar({
  vinculados,
  naoVinculados,
}: {
  vinculados: number;
  naoVinculados: number;
}) {
  const [enviando, setEnviando] = useState(false);
  return (
    <div className="card sticky bottom-3 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 p-4 shadow-lg">
      <p className="text-sm">
        <b>{vinculados}</b> item(ns) pronto(s) para lançar.
        {naoVinculados > 0 && (
          <span className="block text-amber-700">
            {naoVinculados} item(ns) ainda sem produto vinculado NÃO entram no estoque.
          </span>
        )}
      </p>
      <button
        type="submit"
        form={FORM_LANCAR}
        className="btn-primary"
        disabled={enviando || vinculados === 0}
        onClick={(e) => {
          // trava o segundo clique, depois que este já enviou o formulário
          if (e.currentTarget.form?.checkValidity()) setTimeout(() => setEnviando(true), 0);
        }}
      >
        {enviando ? "Aguarde…" : "Lançar em estoque"}
      </button>
    </div>
  );
}
