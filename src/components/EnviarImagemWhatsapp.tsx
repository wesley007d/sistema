"use client";

import { useState } from "react";

/**
 * Transforma um pedaço da página (ex.: a folha da OS) em imagem PNG e manda
 * pelo WhatsApp como foto:
 *  - celular: abre o "compartilhar" do aparelho com a imagem (escolhe WhatsApp);
 *  - computador: copia a imagem e abre a conversa do cliente — é só Ctrl+V.
 * Se não der para copiar, baixa a imagem para anexar na conversa.
 */
export function EnviarImagemWhatsapp({
  alvoId,
  nomeArquivo,
  linkConversa,
  className = "btn-primary",
}: {
  alvoId: string;
  nomeArquivo: string;
  linkConversa: string;
  className?: string;
}) {
  const [estado, setEstado] = useState<"" | "gerando" | "copiada" | "baixada" | "erro">("");

  async function gerar(): Promise<Blob> {
    const el = document.getElementById(alvoId);
    if (!el) throw new Error("folha não encontrada");
    const { toBlob } = await import("html-to-image");
    const blob = await toBlob(el, {
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      cacheBust: true,
      skipFonts: true,
    });
    if (!blob) throw new Error("falha ao gerar imagem");
    return blob;
  }

  async function enviar() {
    setEstado("gerando");
    try {
      const blob = await gerar();
      const arquivo = new File([blob], nomeArquivo, { type: "image/png" });
      // celular e Windows: abre o "Compartilhar" do aparelho com a foto — o
      // WhatsApp instalado aparece na lista e a imagem vai como foto
      if (navigator.canShare?.({ files: [arquivo] })) {
        try {
          // só a foto: com texto junto o WhatsApp do Windows manda apenas o texto
          await navigator.share({ files: [arquivo] });
          setEstado("");
          return;
        } catch (e) {
          if ((e as Error).name === "AbortError") {
            setEstado("");
            return;
          }
        }
      }

      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setEstado("copiada");
      } catch {
        // sem permissão de copiar imagem: baixa o arquivo para anexar
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = nomeArquivo;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setEstado("baixada");
      }
      window.open(linkConversa, "_blank", "noopener");
    } catch {
      setEstado("erro");
    }
  }

  return (
    <div className="relative inline-flex flex-col items-end">
      <button type="button" onClick={enviar} disabled={estado === "gerando"} className={className}>
        {estado === "gerando" ? "Gerando imagem…" : "WhatsApp (imagem)"}
      </button>
      {estado && estado !== "gerando" && (
        <div className="fixed left-1/2 top-24 z-50 w-96 max-w-[90vw] -translate-x-1/2 rounded-lg border-2 border-primary bg-surface p-4 text-sm shadow-2xl">
          {estado === "copiada" && (
            <p>
              <b>A foto da OS foi copiada.</b> Vá na conversa do cliente que abriu
              no WhatsApp, clique na caixa de mensagem, aperte <b>Ctrl+V</b> (a foto
              aparece) e depois <b>Enter</b>.
            </p>
          )}
          {estado === "baixada" && (
            <p>
              <b>Imagem baixada</b> ({nomeArquivo}). Na conversa do cliente, clique
              no clipe e anexe a imagem da pasta Downloads.
            </p>
          )}
          {estado === "erro" && <p>Não consegui gerar a imagem. Tente de novo.</p>}
          <button type="button" onClick={() => setEstado("")} className="mt-2 text-primary">
            fechar
          </button>
        </div>
      )}
    </div>
  );
}
