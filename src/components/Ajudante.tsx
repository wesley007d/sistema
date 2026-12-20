"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import type { Resposta } from "@/lib/ajudante";
import { sugestoes } from "@/lib/ajudante-sugestoes";

type Conversa = { id: number; pergunta: string; resposta: Resposta | null };

/** Carinha do agente: os olhos olham para os lados com o mouse em cima. */
function Carinha({ clara = false }: { clara?: boolean }) {
  return (
    <span className={`carinha-agente ${clara ? "carinha-agente-clara" : ""}`} aria-hidden="true">
      <span className="carinha-agente-olho" />
      <span className="carinha-agente-olho" />
    </span>
  );
}

/** Botão "Pergunte ao Agente" do menu e a janela de perguntas (ver lib/ajudante.ts). */
export function Ajudante({
  allowed,
  className,
  clara = false,
}: {
  allowed: string[];
  className: string;
  /** menu colorido: carinha branca para não sumir no fundo azul */
  clara?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [conversas, setConversas] = useState<Conversa[]>([]);
  const proximoId = useRef(1);
  const fim = useRef<HTMLDivElement>(null);
  const carregando = conversas.some((c) => !c.resposta);

  useEffect(() => {
    if (!aberto) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aberto]);

  useEffect(() => {
    fim.current?.scrollIntoView({ block: "nearest" });
  }, [conversas]);

  async function perguntar(pergunta: string) {
    const p = pergunta.trim();
    if (!p || carregando) return;
    const id = proximoId.current++;
    setTexto("");
    setConversas((l) => [...l.slice(-19), { id, pergunta: p, resposta: null }]);
    let resposta: Resposta;
    try {
      const r = await fetch("/ajudante/perguntar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pergunta: p }),
      });
      const dados = await r.json();
      resposta = r.ok ? dados : { texto: dados.erro ?? "Não consegui responder agora." };
    } catch {
      resposta = { texto: "Não consegui responder agora. Tente de novo." };
    }
    setConversas((l) => l.map((c) => (c.id === id ? { ...c, resposta } : c)));
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className={`com-carinha ${className}`}
      >
        <Carinha clara={clara} />
        Pergunte ao Agente
      </button>

      {aberto && (
        <section
          role="dialog"
          aria-label="Pergunte ao Agente"
          className="card fixed bottom-4 right-4 z-50 flex max-h-[min(36rem,calc(100vh-2rem))] w-[min(24rem,calc(100vw-2rem))] flex-col text-foreground shadow-xl sm:left-64 sm:right-auto"
        >
          <header className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Carinha />
              <div>
              <h2 className="font-semibold">Pergunte ao Agente</h2>
              <p className="text-xs text-muted">Pergunte sobre a loja ou como usar o sistema</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAberto(false)}
              aria-label="Fechar"
              className="rounded p-1 text-muted hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm" aria-live="polite">
            {conversas.map((c) => (
              <div key={c.id} className="space-y-2">
                <p className="ml-8 w-fit justify-self-end rounded-lg bg-primary-soft px-3 py-2">
                  {c.pergunta}
                </p>
                {c.resposta ? (
                  <RespostaView r={c.resposta} aoAbrir={() => setAberto(false)} />
                ) : (
                  <p className="text-muted">Procurando…</p>
                )}
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {sugestoes(allowed).map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={carregando}
                  onClick={() => perguntar(s)}
                  className="rounded-full border border-border px-3 py-1 text-xs hover:bg-surface-2"
                >
                  {s}
                </button>
              ))}
            </div>
            <div ref={fim} />
          </div>

          <form
            className="flex gap-2 border-t border-border p-3"
            onSubmit={(e) => {
              e.preventDefault();
              perguntar(texto);
            }}
          >
            <input
              autoFocus
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={200}
              aria-label="Sua pergunta"
              placeholder="Ex.: vela biz"
              className="input flex-1"
            />
            <button type="submit" disabled={carregando || !texto.trim()} className="btn-primary">
              Perguntar
            </button>
          </form>
        </section>
      )}
    </>
  );
}

function RespostaView({ r, aoAbrir }: { r: Resposta; aoAbrir: () => void }) {
  return (
    <div className="space-y-2">
      <p>{r.texto}</p>
      {r.passos && (
        <ol className="list-decimal space-y-1 pl-5">
          {r.passos.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
      )}
      {r.itens && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {r.itens.map((it, i) => (
            <li key={i} className="px-3 py-2">
              {it.href ? (
                <Link href={it.href} onClick={aoAbrir} className="font-medium hover:underline">
                  {it.titulo}
                </Link>
              ) : (
                <span className="font-medium">{it.titulo}</span>
              )}
              {it.detalhe && <span className="block text-xs text-muted">{it.detalhe}</span>}
            </li>
          ))}
        </ul>
      )}
      {r.link && (
        <Link
          href={r.link.href}
          onClick={aoAbrir}
          className="inline-block font-medium text-primary hover:underline"
        >
          {r.link.label} →
        </Link>
      )}
    </div>
  );
}
