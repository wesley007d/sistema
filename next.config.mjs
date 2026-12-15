/**
 * Headers de segurança estáticos. A Content-Security-Policy (com nonce por
 * requisição) é montada no middleware — ver src/proxy.ts.
 *
 * Arquivo em .mjs (não .ts): o build na Hostinger falha ao compilar um
 * next.config.ts porque o binário nativo do SWC não roda no glibc do
 * servidor deles — um .mjs puro não precisa desse passo de compilação.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
];

// A loja está em Brasília e o servidor da Hostinger roda em UTC: sem isto
// "hoje", "início do dia" e o mês viravam 3 h antes (21h já era amanhã).
process.env.TZ = "America/Sao_Paulo";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // não anuncia "X-Powered-By: Next.js" (facilita quem procura falha por versão)
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
