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
  texto,
  linkConversa,
  className = "btn-primary",
}: {
  alvoId: string;
  nomeArquivo: string;
  texto: string;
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
      const celular = /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);

      if (celular && navigator.canShare?.({ files: [arquivo] })) {
        try {
          await navigator.share({ files: [arquivo], text: texto });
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
        <div className="absolute right-0 top-full z-20 mt-2 w-72 rounded-md border border-border bg-surface p-3 text-xs shadow-lg">
          {estado === "copiada" && (
            <p>
              <b>Imagem copiada!</b> Na conversa do cliente que abriu, aperte{" "}
              <b>Ctrl+V</b> e depois <b>Enter</b> para enviar.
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
