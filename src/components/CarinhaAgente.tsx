"use client";

import { useEffect, useRef } from "react";

const DESLOCAMENTO = 3; // px que a pupila anda dentro do rosto

/**
 * Carinha azul do "Pergunte ao Agente". Os olhos seguem o mouse pela tela
 * inteira (move as pupilas na direção do ponteiro) e piscam de vez em quando.
 * Estilos em globals.css (.carinha-agente).
 */
export function CarinhaAgente() {
  const rosto = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = rosto.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let quadro = 0;
    let x = 0;
    let y = 0;
    const atualizar = () => {
      quadro = 0;
      const r = el.getBoundingClientRect();
      if (r.width === 0) return; // escondida (ex.: impressão)
      const dx = x - (r.left + r.width / 2);
      const dy = y - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy) || 1;
      // perto do rosto anda menos, para não "vesgar" com o mouse em cima
      const forca = Math.min(1, dist / 60) * DESLOCAMENTO;
      el.style.setProperty("--olho-x", `${((dx / dist) * forca).toFixed(2)}px`);
      el.style.setProperty("--olho-y", `${((dy / dist) * forca).toFixed(2)}px`);
    };
    const aoMover = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!quadro) quadro = requestAnimationFrame(atualizar);
    };
    // mouse saiu da janela: olha para frente
    const aoSair = () => {
      el.style.setProperty("--olho-x", "0px");
      el.style.setProperty("--olho-y", "0px");
    };
    window.addEventListener("pointermove", aoMover, { passive: true });
    document.documentElement.addEventListener("pointerleave", aoSair);
    return () => {
      window.removeEventListener("pointermove", aoMover);
      document.documentElement.removeEventListener("pointerleave", aoSair);
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, []);

  return (
    <span ref={rosto} className="carinha-agente" aria-hidden="true">
      <span className="carinha-agente-olho" />
      <span className="carinha-agente-olho" />
    </span>
  );
}
