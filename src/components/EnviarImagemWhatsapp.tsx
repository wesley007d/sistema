"use client";

import { useState } from "react";

/**
 * Transforma um pedaço da página (folha da OS) ou o cupom de uma venda/
 * orçamento (`cupomVendaId`: busca a página do cupom, igual à impressão) em
 * imagem PNG e manda
 * pelo WhatsApp como foto:
 *  - celular: abre o "compartilhar" do aparelho com a imagem (escolhe WhatsApp);
 *  - computador: copia a imagem e abre a conversa do cliente — é só Ctrl+V.
 * Se não der para copiar, baixa a imagem para anexar na conversa.
 */
export function EnviarImagemWhatsapp({
  alvoId,
  cupomVendaId,
  nomeArquivo,
  linkConversa,
  className = "btn-primary",
  salvarNumero,
  numeroDigitado = null,
  dddLoja = null,
}: {
  alvoId?: string;
  cupomVendaId?: string;
  nomeArquivo: string;
  linkConversa: string;
  className?: string;
  /** cliente sem celular válido: pergunta o número na hora; com isto, ele fica salvo no cadastro */
  salvarNumero?: (celular: string) => Promise<void>;
  /** o que já está no cadastro (incompleto), para começar o campo preenchido */
  numeroDigitado?: string | null;
  /** DDD da loja: número digitado sem DDD ganha este */
  dddLoja?: string | null;
}) {
  const [estado, setEstado] = useState<"" | "gerando" | "copiada" | "baixada" | "erro">("");
  const [pedirNumero, setPedirNumero] = useState(false);
  const [numeroNovo, setNumeroNovo] = useState(numeroDigitado ?? "");
  const [salvar, setSalvar] = useState(true);
  const [erroNumero, setErroNumero] = useState("");
  const temNumero = /wa\.me\/\d+/.test(linkConversa);

  /** "(99) 98116-8478", "981168478" (+ DDD da loja), "+55..." → 55DDNNNNNNNNN */
  function normalizar(txt: string): string | null {
    let d = txt.replace(/\D/g, "").replace(/^0+/, "");
    if (d.length === 9 && d.startsWith("9") && dddLoja) d = dddLoja + d;
    if (d.length === 10 || d.length === 11) d = "55" + d;
    return (d.length === 12 || d.length === 13) && d.startsWith("55") ? d : null;
  }

  function clicar() {
    if (temNumero) return enviar(linkConversa);
    setErroNumero("");
    setPedirNumero(true);
  }

  async function confirmarNumero() {
    const n = normalizar(numeroNovo);
    if (!n) {
      setErroNumero("Número incompleto. Digite com DDD, ex.: (99) 98116-8478.");
      return;
    }
    setPedirNumero(false);
    if (salvar && salvarNumero) salvarNumero(numeroNovo).catch(() => {});
    const texto = new URL(linkConversa).searchParams.get("text") ?? "";
    await enviar(`https://wa.me/${n}?text=${encodeURIComponent(texto)}`);
  }

  async function gerar(): Promise<Blob> {
    const { toBlob } = await import("html-to-image");
    let el: HTMLElement | null = alvoId ? document.getElementById(alvoId) : null;
    let limpar = () => {};
    if (!el && cupomVendaId) {
      el = await montarCupom(cupomVendaId);
      const caixa = el.parentElement!;
      limpar = () => caixa.remove();
    }
    if (!el) throw new Error("folha não encontrada");
    try {
      const blob = await toBlob(el, {
        // cupom é estreito: mais resolução para ler bem no celular
        pixelRatio: cupomVendaId ? 3 : 2,
        backgroundColor: "#ffffff",
        cacheBust: true,
        skipFonts: true,
      });
      if (!blob) throw new Error("falha ao gerar imagem");
      return blob;
    } finally {
      limpar();
    }
  }

  async function copiarOuBaixar(blob: Blob) {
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
  }

  async function enviar(linkConversa: string) {
    setEstado("gerando");
    try {
      const blob = await gerar();
      const arquivo = new File([blob], nomeArquivo, { type: "image/png" });
      // cliente com número no cadastro, no computador: NÃO usa o Compartilhar
      // (ele obriga a escolher um contato salvo) — copia a foto e abre a
      // conversa com o número dele direto no WhatsApp, mesmo sem estar salvo
      const numero = linkConversa.match(/wa\.me\/(\d+)/)?.[1];
      const celular = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
      if (numero && !celular) {
        await copiarOuBaixar(blob);
        const texto = new URL(linkConversa).searchParams.get("text") ?? "";
        window.location.href = `whatsapp://send?phone=${numero}&text=${encodeURIComponent(texto)}`;
        return;
      }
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

      await copiarOuBaixar(blob);
      window.open(linkConversa, "_blank", "noopener");
    } catch {
      setEstado("erro");
    }
  }

  return (
    <div className="relative inline-flex flex-col items-end">
      <button type="button" onClick={clicar} disabled={estado === "gerando"} className={className}>
        {estado === "gerando" ? "Gerando imagem…" : "WhatsApp"}
      </button>
      {pedirNumero && (
        <div className="fixed left-1/2 top-24 z-50 w-96 max-w-[90vw] -translate-x-1/2 rounded-lg border-2 border-primary bg-surface p-4 text-left text-sm shadow-2xl">
          <p className="mb-2 font-medium">Qual o WhatsApp do cliente?</p>
          <input
            autoFocus
            type="tel"
            inputMode="tel"
            placeholder="(99) 98116-8478"
            className="input"
            value={numeroNovo}
            onChange={(e) => setNumeroNovo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                confirmarNumero();
              }
            }}
          />
          {erroNumero && <p className="mt-1 text-xs text-red-600">{erroNumero}</p>}
          {salvarNumero && (
            <label className="mt-2 flex items-center gap-2">
              <input type="checkbox" checked={salvar} onChange={(e) => setSalvar(e.target.checked)} />
              Salvar no cadastro do cliente
            </label>
          )}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={confirmarNumero} className="btn-primary">
              Abrir conversa
            </button>
            <button type="button" onClick={() => setPedirNumero(false)} className="btn-ghost">
              Cancelar
            </button>
            <button type="button" onClick={() => { setPedirNumero(false); enviar(linkConversa); }} className="ml-auto text-xs text-muted underline">
              escolher contato
            </button>
          </div>
        </div>
      )}
      {estado && estado !== "gerando" && (
        <div className="fixed left-1/2 top-24 z-50 w-96 max-w-[90vw] -translate-x-1/2 rounded-lg border-2 border-primary bg-surface p-4 text-sm shadow-2xl">
          {estado === "copiada" && (
            <p>
              <b>A foto foi copiada.</b> Vá na conversa do cliente que abriu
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

/** Busca o cupom (mesma página da impressão) e põe fora da tela para virar foto. */
async function montarCupom(vendaId: string): Promise<HTMLElement> {
  const res = await fetch(`/vendas/${vendaId}/cupom`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const cupom = doc.getElementById("cupom");
  if (!cupom) throw new Error("cupom não encontrado");
  const caixa = document.createElement("div");
  caixa.style.cssText = "position:fixed;left:-10000px;top:0;";
  caixa.innerHTML = cupom.outerHTML;
  const el = caixa.firstElementChild as HTMLElement;
  el.removeAttribute("id");
  el.style.width = "360px";
  el.style.maxWidth = "none";
  document.body.append(caixa);
  await Promise.all(
    Array.from(el.querySelectorAll("img")).map((i) =>
      i.complete
        ? null
        : new Promise((r) => {
            i.addEventListener("load", r, { once: true });
            i.addEventListener("error", r, { once: true });
          }),
    ),
  );
  return el;
}
