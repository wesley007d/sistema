"use client";

import { useState } from "react";
import { BotaoPixQrCode, type PixLoja } from "@/components/PixQrCode";

const FORMAS = ["Dinheiro", "Pix", "Débito", "Crédito", "Transferência", "Boleto"];

/** Valor + forma da baixa; com Pix (conta a receber), mostra o QR Code do valor. */
export function CamposBaixa({
  saldo,
  pix,
  txid,
}: {
  saldo: number;
  /** chave Pix da loja — só em conta a receber */
  pix: PixLoja | null;
  txid: string;
}) {
  const [valor, setValor] = useState(saldo.toFixed(2));
  const [forma, setForma] = useState("");
  const ehPix = forma === "Pix";

  return (
    <>
      <div>
        <label className="label">Valor</label>
        <input
          name="valor"
          type="number"
          step="0.01"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          className="input w-32"
        />
      </div>
      <div>
        <label className="label">Forma</label>
        <select
          name="formaPagamento"
          className="input w-36"
          value={forma}
          onChange={(e) => setForma(e.target.value)}
        >
          <option value="">— escolha —</option>
          {FORMAS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>
      {ehPix && pix && (
        <div>
          <BotaoPixQrCode
            pix={pix}
            valor={Number(valor) || 0}
            txid={txid}
            className="btn-ghost"
          />
        </div>
      )}
      {ehPix && !pix && (
        <p className="w-full text-xs text-amber-700">
          Para gerar o QR Code, cadastre a chave Pix da loja em Configurações.
        </p>
      )}
    </>
  );
}
