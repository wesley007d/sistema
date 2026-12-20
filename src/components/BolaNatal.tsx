"use client";

/**
 * Bola de Natal do menu: balança devagar e, ao clicar, faz nevar por alguns
 * segundos. A neve não bloqueia cliques. Estilos em globals.css (.bola-natal,
 * .neve-natal). Quem mostra ou não (época do ano) é o layout.
 */
export function BolaNatal({ pequena = false }: { pequena?: boolean }) {
  function nevar() {
    if (document.querySelector(".neve-natal")) return;
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const camada = document.createElement("div");
    camada.className = "neve-natal";
    camada.setAttribute("aria-hidden", "true");
    const total = reduzir ? 25 : 90;
    for (let i = 0; i < total; i++) {
      const floco = document.createElement("span");
      const bolinha = Math.random() < 0.5;
      floco.textContent = bolinha ? "●" : "❄";
      const tamanho = (10 + Math.random() * 14) * (bolinha ? 0.45 : 1);
      floco.style.left = `${Math.random() * 100}%`;
      floco.style.fontSize = `${tamanho}px`;
      floco.style.opacity = String(0.6 + Math.random() * 0.4);
      floco.style.animationDuration = `${4 + Math.random() * 3}s`;
      floco.style.animationDelay = `${Math.random() * 2}s`;
      floco.style.setProperty("--desvio", `${(Math.random() - 0.5) * 120}px`);
      camada.appendChild(floco);
    }
    document.body.appendChild(camada);
    window.setTimeout(() => camada.remove(), 9500);
  }

  return (
    <button
      type="button"
      onClick={nevar}
      title="Feliz Natal!"
      aria-label="Feliz Natal! Clique para nevar"
      className={`bola-natal ${pequena ? "bola-natal-pequena" : ""}`}
    >
      <span className="bola-natal-gancho" />
      <span className="bola-natal-tampa" />
      <span className="bola-natal-corpo">A</span>
    </button>
  );
}
