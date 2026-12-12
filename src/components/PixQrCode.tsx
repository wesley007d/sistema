"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { brCodePix } from "@/lib/pix";
import { money } from "@/lib/format";
import { CopyButton } from "@/components/CopyButton";

export interface PixLoja {
  chave: string;
  nome: string;
  cidade: string;
}

/**
 * Botão "QR Code Pix" (opcional): abre o QR em tela grande com o valor já
 * preenchido. Não confirma o pagamento sozinho — quem confere no app do banco
 * é o caixa. Quem preferir a maquininha simplesmente não clica.
 */
export function BotaoPixQrCode({
  pix,
  valor,
  txid,
  className = "btn-ghost px-2 py-1 text-xs",
}: {
  pix: PixLoja;
  valor: number;
  txid?: string;
  className?: string;
}) {
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aberto]);

  if (!(valor > 0)) return null;
  const codigo = brCodePix({ ...pix, valor, txid });

  return (
    <>
      <button type="button" className={className} onClick={() => setAberto(true)}>
        QR Code Pix
      </button>
      {aberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setAberto(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-6 text-center text-black shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm text-gray-600">Pague com Pix</p>
            <p className="mb-4 text-3xl font-bold">{money(valor)}</p>
            <div className="mx-auto w-fit rounded-lg border border-gray-200 bg-white p-3">
              <QRCodeSVG value={codigo} size={256} marginSize={0} />
            </div>
            <p className="mt-3 text-xs text-gray-600">
              {pix.nome} · chave {pix.chave}
            </p>
            <CopyButton texto={codigo} className="btn-ghost mt-3 w-full text-sm" />
            <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Confira no app do banco se o Pix caiu antes de finalizar a venda.
            </p>
            <button
              type="button"
              className="btn-primary mt-3 w-full"
              onClick={() => setAberto(false)}
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </>
  );
}
