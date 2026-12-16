"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Linha de tabela que abre `href` ao clicar em qualquer parte dela.
 * Cliques em botões, links, campos e formulários dentro da linha seguem
 * funcionando normalmente (não abrem a página).
 */
export function LinhaLink({
  href,
  className = "",
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <tr
      className={`cursor-pointer ${className}`}
      onMouseEnter={() => router.prefetch(href)}
      onClick={(e) => {
        const alvo = e.target as HTMLElement;
        if (alvo.closest("a, button, input, select, textarea, label, form")) return;
        // não abrir se a pessoa só estava selecionando texto
        if (window.getSelection()?.toString()) return;
        if (e.ctrlKey || e.metaKey) window.open(href, "_blank");
        else router.push(href);
      }}
    >
      {children}
    </tr>
  );
}
