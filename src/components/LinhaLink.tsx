"use client";

import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";

/**
 * Linha (de tabela ou de lista) que abre `href` ao clicar em qualquer parte
 * dela — no nome, no valor, em qualquer lugar. Cliques em botões, links,
 * campos e formulários dentro da linha seguem funcionando normalmente (não
 * abrem a página). `as="div"` para listas em cartões (fora de `<table>`).
 */
export function LinhaLink({
  href,
  className = "",
  as = "tr",
  children,
}: {
  href: string;
  className?: string;
  as?: "tr" | "div";
  children: ReactNode;
}) {
  const router = useRouter();
  const props = {
    className: `cursor-pointer ${className}`,
    onMouseEnter: () => router.prefetch(href),
    onClick: (e: MouseEvent<HTMLElement>) => {
      const alvo = e.target as HTMLElement;
      if (alvo.closest("a, button, input, select, textarea, label, form, details, summary"))
        return;
      // não abrir se a pessoa só estava selecionando texto
      if (window.getSelection()?.toString()) return;
      if (e.ctrlKey || e.metaKey) window.open(href, "_blank");
      else router.push(href);
    },
  };
  return as === "div" ? <div {...props}>{children}</div> : <tr {...props}>{children}</tr>;
}
