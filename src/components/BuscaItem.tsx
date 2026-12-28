"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { relevancia } from "@/lib/busca";

export interface ItemBusca {
  id: string;
  nome: string;
  /** códigos que, digitados inteiros, trazem o item primeiro (SKU, barras) */
  codigos: (string | null | undefined)[];
  /** outros campos onde a palavra pode bater (ex.: marca) */
  extras?: (string | null | undefined)[];
  /** linha de baixo: código, preço, estoque… */
  detalhe?: React.ReactNode;
  /** texto à direita (preço) */
  direita?: React.ReactNode;
}

const norm = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Campo de busca com lista de resultados (como no PDV): digita o nome, código
 * ou marca, as palavras em qualquer ordem; o mais parecido vem primeiro.
 * ↑/↓ escolhem, Enter adiciona, Esc fecha.
 */
export function BuscaItem({
  itens,
  onEscolher,
  placeholder = "Digite o nome ou código…",
  limite = 30,
  flutuante = false,
}: {
  itens: ItemBusca[];
  onEscolher: (id: string) => void;
  placeholder?: string;
  limite?: number;
  /** dentro de tabela com rolagem: a lista abre por cima, sem ser cortada */
  flutuante?: boolean;
}) {
  const [termo, setTermo] = useState("");
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const listaRef = useRef<HTMLUListElement>(null);
  const caixaRef = useRef<HTMLDivElement>(null);

  const resultados = useMemo(() => {
    const t = termo.trim();
    if (!t) return [];
    const palavras = norm(t).split(/\s+/).filter(Boolean);
    return itens
      .filter((it) => {
        const texto = norm([it.nome, ...it.codigos, ...(it.extras ?? [])].join(" "));
        return palavras.every((p) => texto.includes(p));
      })
      .map((it) => ({ it, n: relevancia(t, { nome: it.nome, codigos: it.codigos }) }))
      .sort((a, b) => b.n - a.n || a.it.nome.localeCompare(b.it.nome, "pt-BR"))
      .slice(0, limite)
      .map((r) => r.it);
  }, [termo, itens, limite]);

  // busca nova: lista volta ao topo (o primeiro é marcado no onChange)
  useEffect(() => {
    if (listaRef.current) listaRef.current.scrollTop = 0;
  }, [resultados]);

  // lista flutuante acompanha o campo; sem espaço embaixo, abre para cima
  const [pos, setPos] = useState<React.CSSProperties>();
  useEffect(() => {
    if (!flutuante || !aberto) return;
    const medir = () => {
      const r = caixaRef.current?.getBoundingClientRect();
      if (!r) return;
      const largura = Math.min(Math.max(r.width, 420), window.innerWidth - 16);
      const acima = window.innerHeight - r.bottom < 300 && r.top > 300;
      setPos({
        position: "fixed",
        width: largura,
        left: Math.max(8, Math.min(r.left, window.innerWidth - largura - 8)),
        ...(acima ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom }),
      });
    };
    medir();
    window.addEventListener("scroll", medir, true);
    window.addEventListener("resize", medir);
    return () => {
      window.removeEventListener("scroll", medir, true);
      window.removeEventListener("resize", medir);
    };
  }, [flutuante, aberto]);

  // clicar fora fecha a lista
  useEffect(() => {
    const fora = (e: MouseEvent) => {
      if (caixaRef.current && !caixaRef.current.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  function escolher(id: string) {
    onEscolher(id);
    setTermo("");
    setAberto(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAberto(true);
      setAtivo((a) => {
        const n = Math.min(a + 1, resultados.length - 1);
        listaRef.current?.children[n]?.scrollIntoView({ block: "nearest" });
        return n;
      });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAtivo((a) => {
        const n = Math.max(a - 1, 0);
        listaRef.current?.children[n]?.scrollIntoView({ block: "nearest" });
        return n;
      });
    } else if (e.key === "Enter") {
      // Enter aqui adiciona o item; não deixa enviar o formulário da OS
      e.preventDefault();
      const it = resultados[ativo];
      if (it) escolher(it.id);
    } else if (e.key === "Escape") {
      setAberto(false);
    }
  }

  return (
    <div ref={caixaRef} className="relative">
      <input
        type="search"
        className="input"
        value={termo}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          setTermo(e.target.value);
          setAtivo(0);
          setAberto(true);
        }}
        onFocus={() => setAberto(true)}
        onKeyDown={onKeyDown}
      />
      {aberto && termo.trim() && (
        <ul
          ref={listaRef}
          style={flutuante ? pos : undefined}
          className="absolute z-20 mt-1 max-h-72 w-full min-w-80 overflow-auto rounded-md border border-border bg-surface shadow-lg"
        >
          {resultados.length === 0 && (
            <li className="px-3 py-2 text-sm text-muted">Nada encontrado.</li>
          )}
          {resultados.map((it, i) => (
            <li key={it.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => escolher(it.id)}
                onMouseEnter={() => setAtivo(i)}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${
                  i === ativo ? "bg-background" : ""
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{it.nome}</span>
                  {it.detalhe && <span className="block text-xs text-muted">{it.detalhe}</span>}
                </span>
                {it.direita && <span className="shrink-0 font-medium">{it.direita}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
