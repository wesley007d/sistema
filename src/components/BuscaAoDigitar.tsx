"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/**
 * Campo de busca de lista que já filtra enquanto digita (sem apertar Enter):
 * espera uma pausa curta na digitação e atualiza o `?q=` da página,
 * mantendo os outros filtros da URL.
 */
export function BuscaAoDigitar({
  placeholder,
  param = "q",
  className = "input max-w-md",
  espera = 300,
}: {
  placeholder: string;
  param?: string;
  className?: string;
  espera?: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [valor, setValor] = useState(params.get(param) ?? "");
  const [pendente, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function aplicar(texto: string) {
    const qs = new URLSearchParams(params.toString());
    if (texto.trim()) qs.set(param, texto.trim());
    else qs.delete(param);
    const url = qs.toString() ? `${pathname}?${qs}` : pathname;
    startTransition(() => router.replace(url, { scroll: false }));
  }

  return (
    <div className="relative max-w-md flex-1">
      <input
        type="search"
        value={valor}
        placeholder={placeholder}
        className={`${className} w-full`}
        autoComplete="off"
        onChange={(e) => {
          const v = e.target.value;
          setValor(v);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => aplicar(v), espera);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (timer.current) clearTimeout(timer.current);
            aplicar(valor);
          }
        }}
      />
      {pendente && (
        <span className="pointer-events-none absolute right-8 top-1/2 -translate-y-1/2 text-xs text-muted">
          buscando…
        </span>
      )}
    </div>
  );
}
