"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Quadro para o cliente assinar com o dedo (celular/tablet) ou com o mouse.
 * Grava a imagem PNG (data URL) num input escondido com o `name` dado — vazio
 * enquanto ninguém assinou.
 */
export function AssinaturaPad({
  name = "assinatura",
  altura = 150,
}: {
  name?: string;
  altura?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const desenhando = useRef(false);
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const [imagem, setImagem] = useState("");

  // ajusta a resolução do canvas ao tamanho real na tela (traço nítido)
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    c.width = w * ratio;
    c.height = altura * ratio;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111";
  }, [altura]);

  function ponto(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function comecar(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    desenhando.current = true;
    ultimo.current = ponto(e);
  }

  function mover(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!desenhando.current || !ultimo.current) return;
    const ctx = e.currentTarget.getContext("2d");
    if (!ctx) return;
    const p = ponto(e);
    ctx.beginPath();
    ctx.moveTo(ultimo.current.x, ultimo.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ultimo.current = p;
  }

  function terminar() {
    if (!desenhando.current) return;
    desenhando.current = false;
    ultimo.current = null;
    const c = canvasRef.current;
    if (c) setImagem(c.toDataURL("image/png"));
  }

  function limpar() {
    const c = canvasRef.current;
    const ctx = c?.getContext("2d");
    if (c && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.restore();
    }
    setImagem("");
  }

  return (
    <div>
      <input type="hidden" name={name} value={imagem} />
      <div className="relative rounded-md border border-dashed border-border-strong bg-white">
        <canvas
          ref={canvasRef}
          style={{ height: altura, touchAction: "none" }}
          className="block w-full cursor-crosshair"
          onPointerDown={comecar}
          onPointerMove={mover}
          onPointerUp={terminar}
          onPointerLeave={terminar}
          onPointerCancel={terminar}
        />
        {!imagem && (
          <span className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs text-gray-400">
            assine aqui com o dedo ou o mouse
          </span>
        )}
        <div className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-gray-300" />
      </div>
      <div className="mt-1 flex justify-between text-xs">
        <span className={imagem ? "text-green-700" : "text-muted"}>
          {imagem ? "✓ assinado" : "não assinado"}
        </span>
        <button type="button" onClick={limpar} className="text-red-600 hover:underline">
          Limpar
        </button>
      </div>
    </div>
  );
}
