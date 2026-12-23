import { epocaDeNatal } from "@/lib/natal";

/**
 * Gorro de Papai Noel por cima da porca (engrenagem) da marca Auto Peças System.
 * Só aparece na época de Natal (lib/natal.ts: 1º/12 a 6/1) e some sozinho
 * depois. O elemento pai precisa ser `relative`; o tamanho segue o ícone.
 */
export function GorroNatal() {
  if (!epocaDeNatal()) return null;
  return (
    <svg
      viewBox="0 0 64 52"
      aria-hidden="true"
      className="pointer-events-none absolute -left-[22%] -top-[72%] w-[110%] -rotate-[14deg] drop-shadow"
    >
      {/* corpo vermelho, caindo para a direita */}
      <path d="M8 40 C10 22 22 6 40 6 C52 6 58 14 56 24 C52 18 46 16 42 20 C40 26 44 34 46 40 Z" fill="#dc2626" />
      <path d="M20 40 C22 26 30 14 40 10 C34 18 32 30 34 40 Z" fill="#b91c1c" opacity="0.55" />
      {/* barra branca */}
      <rect x="3" y="36" width="48" height="12" rx="6" fill="#ffffff" stroke="#e5e7eb" />
      {/* pompom */}
      <circle cx="56" cy="26" r="6.5" fill="#ffffff" stroke="#e5e7eb" />
    </svg>
  );
}
