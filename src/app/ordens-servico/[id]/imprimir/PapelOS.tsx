"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Papel da impressão da OS — separado do cupom do PDV, para a OS poder sair
 * numa impressora de folha A4 enquanto o cupom continua na térmica.
 * Fica salvo neste computador.
 */
type PapelOS = "A4" | "80";
const CHAVE = "osPapel";
const MUDOU = "osPapel:mudou";

function lerPapelOS(): PapelOS {
  try {
    const v = localStorage.getItem(CHAVE);
    if (v === "A4" || v === "80") return v;
  } catch {}
  return "A4";
}

function assinar(cb: () => void) {
  window.addEventListener(MUDOU, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(MUDOU, cb);
    window.removeEventListener("storage", cb);
  };
}

const OPCOES: { valor: PapelOS; label: string }[] = [
  { valor: "A4", label: "Folha A4" },
  { valor: "80", label: "Térmica 80mm" },
];

function css(papel: PapelOS) {
  if (papel === "A4")
    return `@page { size: A4 portrait; margin: 10mm; }
      @media print {
        html, body { background: #fff !important; margin: 0; padding: 0; }
        #folha-os > div { max-width: none !important; width: 100% !important; padding: 0 !important; font-size: 12px; }
      }`;
  // térmica: coluna estreita, uma informação embaixo da outra
  return `@page { margin: 0; }
    #folha-os > div { width: 72mm !important; max-width: none !important; padding: 1mm !important; font-size: 10.5px !important; }
    #folha-os .grid { grid-template-columns: 1fr !important; }
    #folha-os .flex.justify-between.border-b-2 { flex-direction: column; }
    #folha-os .flex.justify-between.border-b-2 > div { text-align: left !important; }
    #folha-os .ml-auto.w-64, #folha-os .w-64 { width: 100% !important; }
    #folha-os .mt-12.flex { flex-direction: column; gap: 2.5rem; }
    @media print { html, body { background: #fff !important; margin: 0; padding: 0; } }`;
}

export function PapelOS({ autoPrint }: { autoPrint: boolean }) {
  const papel = useSyncExternalStore(assinar, lerPapelOS, () => null);
  const atual = papel ?? "A4";

  const jaImprimiu = useRef(false);
  useEffect(() => {
    if (!papel || !autoPrint || jaImprimiu.current) return;
    jaImprimiu.current = true;
    const t = setTimeout(() => window.print(), 300);
    return () => clearTimeout(t);
  }, [papel, autoPrint]);

  function escolher(p: PapelOS) {
    try {
      localStorage.setItem(CHAVE, p);
    } catch {}
    window.dispatchEvent(new Event(MUDOU));
  }

  return (
    <>
      <style>{css(atual)}</style>
      <div className="mx-auto mb-3 max-w-3xl px-4 font-sans text-xs print:hidden">
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-gray-300 bg-white p-2">
          <span className="text-gray-600">Papel da impressora da OS:</span>
          {OPCOES.map((o) => (
            <button
              key={o.valor}
              type="button"
              onClick={() => escolher(o.valor)}
              className={`rounded border px-2 py-1 ${
                atual === o.valor
                  ? "border-black bg-black text-white"
                  : "border-gray-300 bg-white text-black"
              }`}
            >
              {o.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => window.print()}
            className="ml-auto rounded bg-black px-3 py-1 text-white"
          >
            🖨 Imprimir
          </button>
        </div>
        <p className="mt-1 text-gray-500">
          Na janela de impressão, em <b>Destino</b>, escolha a impressora de folha
          A4. O Chrome lembra a última impressora usada.
        </p>
      </div>
    </>
  );
}
