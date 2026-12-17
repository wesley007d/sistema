"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { faturarOS } from "../actions";

function BotaoGerar({ habilitado }: { habilitado: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={!habilitado || pending}
      className="btn-primary w-full disabled:opacity-50"
    >
      {pending ? "Aguarde…" : "Gerar nota(s)"}
    </button>
  );
}

/** Notas da OS: começam desmarcadas, para ninguém gerar nota sem querer. */
export function FaturarOSForm({
  id,
  podeNfse,
  podeNfe,
}: {
  id: string;
  podeNfse: boolean;
  podeNfe: boolean;
}) {
  const [nfse, setNfse] = useState(false);
  const [nfe, setNfe] = useState(false);

  return (
    <form action={faturarOS.bind(null, id)} className="space-y-2 text-sm">
      {podeNfse && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="gerarNfse"
            value="1"
            checked={nfse}
            onChange={(e) => setNfse(e.target.checked)}
          />
          Gerar NFS-e (serviços)
        </label>
      )}
      {podeNfe && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="gerarNfe"
            value="1"
            checked={nfe}
            onChange={(e) => setNfe(e.target.checked)}
          />
          Gerar NF-e (peças)
        </label>
      )}
      <BotaoGerar habilitado={(podeNfse && nfse) || (podeNfe && nfe)} />
      <p className="text-xs text-muted">
        Só marque se for emitir nota fiscal. As notas são criadas como rascunho e
        vinculadas à OS. Emita na tela da nota.
      </p>
    </form>
  );
}
