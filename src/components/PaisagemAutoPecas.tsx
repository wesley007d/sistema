/**
 * Ilustração do banner do painel: fachada de loja de autopeças com uma moto na
 * frente. Toldo e letreiro usam a cor primária da empresa (var(--primary)),
 * então acompanham o tema escolhido em Configurações.
 */
const CORES_LUZ = ["#ef4444", "#facc15", "#22c55e", "#3b82f6"];

/** Lâmpadas de um fio de pisca-pisca entre x0 e x1, penduradas na altura y. */
function Lampadas({ x0, x1, y, passo }: { x0: number; x1: number; y: number; passo: number }) {
  const total = Math.floor((x1 - x0) / passo);
  return (
    <>
      {Array.from({ length: total + 1 }, (_, i) => {
        const x = x0 + i * passo;
        const queda = i % 2 === 0 ? 5 : 3;
        return (
          <g key={i}>
            <rect x={x - 1.5} y={y + queda - 3} width="3" height="3" fill="#374151" />
            <ellipse
              cx={x}
              cy={y + queda + 3}
              rx="3"
              ry="4.2"
              fill={CORES_LUZ[i % CORES_LUZ.length]}
              className="pisca-natal"
              style={{ animationDelay: `${(i % 4) * 0.35}s` }}
            />
          </g>
        );
      })}
    </>
  );
}

/** Fio do pisca-pisca: barriguinhas entre x0 e x1. */
function fio(x0: number, x1: number, y: number, n: number) {
  const w = (x1 - x0) / n;
  let d = `M${x0} ${y}`;
  for (let i = 0; i < n; i++) d += ` q${w / 2} 7 ${w} 0`;
  return d;
}

/**
 * Enfeites de Natal da loja (quem decide a época é a página): neve no telhado
 * e na calçada, pisca-pisca no prédio e no toldo, guirlanda na porta, árvore,
 * gorro no letreiro, presente na moto e flocos no céu.
 */
function EnfeitesNatal() {
  return (
    <g>
      {/* flocos no céu */}
      <g fill="#ffffff">
        {[
          [270, 30], [330, 60], [380, 22], [455, 66], [500, 30], [610, 40],
          [230, 70], [590, 118], [150, 100], [60, 120], [470, 14], [350, 12],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2.6 : 1.8} opacity="0.95" />
        ))}
      </g>
      {/* neve no telhado e na calçada */}
      <path
        d="M246 90 q4 -9 14 -7 q10 -6 22 -2 q12 -7 26 -1 q14 -6 28 0 q14 -7 28 -1 q14 -6 28 0 q14 -7 28 -1 q14 -6 28 0 q14 -7 28 -1 q14 -5 26 0 q10 -4 16 3 v4 h-308 z"
        fill="#ffffff"
        stroke="#e2e8f0"
      />
      <path d="M0 230 q40 -5 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 v-2 h-640 z" fill="#ffffff" opacity="0.9" />
      {/* pisca-pisca no alto do prédio e na beira do toldo */}
      <path d={fio(254, 546, 132, 12)} fill="none" stroke="#374151" strokeWidth="1.2" />
      <Lampadas x0={266} x1={546} y={130} passo={24} />
      <path d={fio(264, 536, 160, 12)} fill="none" stroke="#374151" strokeWidth="1.2" />
      <Lampadas x0={276} x1={536} y={158} passo={22} />
      {/* neve em cima do letreiro (o alto do prédio fica cortado no banner) */}
      <path d="M291 100 q1 -6 8 -6 q8 -4 16 -1 q10 -4 20 0 q10 -4 20 0 q10 -4 20 0 q10 -4 20 0 q10 -4 20 0 q10 -4 20 0 q10 -4 20 0 q10 -4 20 0 q8 -3 14 1 q6 0 7 6 q-6 -2 -12 1 q-8 -3 -16 0 q-10 -3 -20 0 q-10 -3 -20 0 q-10 -3 -20 0 q-10 -3 -20 0 q-10 -3 -20 0 q-10 -3 -20 0 q-10 -3 -20 0 q-10 -3 -20 0 q-8 -3 -14 0 z" fill="#ffffff" />
      {/* gorro de Papai Noel no canto do letreiro */}
      <g transform="translate(282 104) rotate(-20) scale(0.85)">
        <path d="M2 18 C8 4 22 -4 34 0 C28 4 26 10 30 18 Z" fill="#dc2626" />
        <rect x="-1" y="15" width="34" height="8" rx="4" fill="#ffffff" stroke="#e5e7eb" />
        <circle cx="35" cy="1" r="4.5" fill="#ffffff" stroke="#e5e7eb" />
      </g>
      {/* guirlanda na porta */}
      <g transform="translate(485 190)">
        <circle r="10" fill="none" stroke="#15803d" strokeWidth="6" />
        <circle r="10" fill="none" stroke="#22c55e" strokeWidth="2" strokeDasharray="2 4" />
        {[0, 72, 144, 216, 288].map((a) => (
          <circle key={a} r="1.8" fill="#ef4444" transform={`rotate(${a}) translate(0 -10)`} />
        ))}
        <path d="M0 10 l-6 5 l0 -7 z M0 10 l6 5 l0 -7 z" fill="#dc2626" />
        <circle cy="10" r="2" fill="#b91c1c" />
      </g>
      {/* arvorezinha na calçada, ao lado da porta */}
      <g transform="translate(532 228)">
        <rect x="-3" y="-7" width="6" height="7" fill="#92400e" />
        <path d="M-15 -7 L0 -24 L15 -7 Z M-12 -18 L0 -34 L12 -18 Z M-9 -28 L0 -42 L9 -28 Z" fill="#16a34a" />
        <circle cx="-6" cy="-12" r="2" fill="#ef4444" />
        <circle cx="6" cy="-14" r="2" fill="#facc15" />
        <circle cx="-3" cy="-24" r="2" fill="#3b82f6" />
        <circle cx="4" cy="-31" r="1.8" fill="#ef4444" />
        <path d="M0 -48 l2 4.5 l5 0.4 l-3.8 3.2 l1.2 4.9 l-4.4 -2.7 l-4.4 2.7 l1.2 -4.9 l-3.8 -3.2 l5 -0.4 z" fill="#facc15" />
      </g>
      {/* presente na garupa da moto */}
      <g transform="translate(118 178)">
        <rect x="0" y="4" width="18" height="14" rx="1.5" fill="#dc2626" />
        <rect x="-1" y="1" width="20" height="5" rx="1" fill="#b91c1c" />
        <rect x="7.5" y="1" width="3" height="17" fill="#facc15" />
        <path d="M9 1 q-7 -7 -8 -1 z M9 1 q7 -7 8 -1 z" fill="#facc15" />
      </g>
    </g>
  );
}

export function PaisagemAutoPecas({
  className = "",
  natal = false,
}: {
  className?: string;
  /** época de Natal: enfeita a loja */
  natal?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 640 280"
      preserveAspectRatio="xMaxYMax slice"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ap-ceu" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dbeafe" />
          <stop offset="1" stopColor="#f8fafc" />
        </linearGradient>
        <linearGradient id="ap-predio" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e5e7eb" />
        </linearGradient>
      </defs>

      <rect width="640" height="280" fill="url(#ap-ceu)" />
      {/* sol e nuvens */}
      <circle cx="560" cy="70" r="46" fill="#fde68a" opacity="0.85" />
      <g fill="#ffffff" opacity="0.9">
        <ellipse cx="170" cy="58" rx="38" ry="12" />
        <ellipse cx="196" cy="50" rx="24" ry="12" />
        <ellipse cx="420" cy="40" rx="30" ry="9" />
      </g>
      {/* cidade ao fundo */}
      <g fill="#cbd5e1" opacity="0.7">
        <rect x="40" y="150" width="46" height="80" rx="2" />
        <rect x="92" y="128" width="34" height="102" rx="2" />
        <rect x="560" y="140" width="40" height="90" rx="2" />
        <rect x="604" y="160" width="36" height="70" rx="2" />
      </g>

      {/* calçada e rua */}
      <rect y="228" width="640" height="18" fill="#d1d5db" />
      <rect y="246" width="640" height="34" fill="#4b5563" />
      <g fill="#f8fafc" opacity="0.8">
        <rect x="30" y="261" width="44" height="4" rx="2" />
        <rect x="130" y="261" width="44" height="4" rx="2" />
        <rect x="230" y="261" width="44" height="4" rx="2" />
        <rect x="330" y="261" width="44" height="4" rx="2" />
        <rect x="430" y="261" width="44" height="4" rx="2" />
        <rect x="530" y="261" width="44" height="4" rx="2" />
      </g>

      {/* prédio da loja */}
      <rect x="250" y="88" width="300" height="140" fill="url(#ap-predio)" stroke="#d1d5db" />
      {/* letreiro */}
      <rect x="290" y="96" width="220" height="34" rx="6" style={{ fill: "var(--primary)" }} />
      <text
        x="400"
        y="119"
        textAnchor="middle"
        fontSize="17"
        fontWeight="800"
        letterSpacing="3"
        fill="#ffffff"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        AUTO PEÇAS
      </text>
      {/* toldo listrado */}
      <path d="M250 138 h300 l-12 22 h-276 z" style={{ fill: "var(--primary)" }} />
      <g fill="#ffffff" opacity="0.85">
        <path d="M280 138 h24 l-4 22 h-24 z" />
        <path d="M328 138 h24 l-3 22 h-24 z" />
        <path d="M376 138 h24 l-1 22 h-24 z" />
        <path d="M424 138 h24 l1 22 h-24 z" />
        <path d="M472 138 h24 l3 22 h-24 z" />
        <path d="M520 138 h18 l2 22 h-20 z" />
      </g>
      {/* vitrine com pneus e peças */}
      <rect x="268" y="168" width="170" height="56" rx="3" fill="#e0f2fe" stroke="#94a3b8" />
      <g>
        <circle cx="296" cy="200" r="17" fill="#1f2937" />
        <circle cx="296" cy="200" r="7" fill="#9ca3af" />
        <circle cx="336" cy="200" r="17" fill="#1f2937" />
        <circle cx="336" cy="200" r="7" fill="#9ca3af" />
      </g>
      {/* engrenagem */}
      <g transform="translate(395 196)" fill="#64748b">
        <circle r="13" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <rect key={a} x="-3.5" y="-18" width="7" height="8" rx="1" transform={`rotate(${a})`} />
        ))}
        <circle r="5" fill="#e0f2fe" />
      </g>
      {/* porta */}
      <rect x="456" y="168" width="58" height="60" rx="3" fill="#475569" />
      <rect x="463" y="175" width="44" height="30" rx="2" fill="#bae6fd" opacity="0.8" />
      <circle cx="506" cy="210" r="2.5" fill="#fbbf24" />

      {/* moto na frente */}
      <g transform="translate(110 186)">
        <circle cx="0" cy="40" r="20" fill="none" stroke="#111827" strokeWidth="7" />
        <circle cx="0" cy="40" r="5" fill="#6b7280" />
        <circle cx="92" cy="40" r="20" fill="none" stroke="#111827" strokeWidth="7" />
        <circle cx="92" cy="40" r="5" fill="#6b7280" />
        {/* quadro e tanque */}
        <path d="M0 40 L30 14 H62 L92 40" fill="none" stroke="#374151" strokeWidth="5" strokeLinejoin="round" />
        <path d="M28 14 q14 -16 36 -6 l6 10 h-46 z" style={{ fill: "var(--primary)" }} />
        {/* banco */}
        <path d="M14 10 h22 q4 0 4 4 v2 h-30 z" fill="#111827" />
        {/* motor */}
        <rect x="40" y="22" width="22" height="16" rx="3" fill="#6b7280" />
        {/* guidão e farol */}
        <path d="M70 10 L84 -4 h10" fill="none" stroke="#111827" strokeWidth="4" strokeLinecap="round" />
        <circle cx="90" cy="6" r="6" fill="#fde68a" stroke="#111827" strokeWidth="2" />
      </g>

      {natal && <EnfeitesNatal />}
    </svg>
  );
}
