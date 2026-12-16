import crypto from "crypto";

/**
 * Link público de uma OS para mandar ao cliente (WhatsApp). O token é o id da
 * OS + assinatura HMAC (com a empresa dentro), então ninguém consegue montar o
 * link de outra OS trocando o id. Não expira; trocar o segredo invalida todos.
 */

function segredo(): string {
  const s = process.env.AUTORIZACAO_SECRET || process.env.CRON_SECRET;
  if (!s) throw new Error("Link da OS não está configurado no servidor.");
  return s;
}

const assinar = (companyId: string, osId: string) =>
  crypto
    .createHmac("sha256", segredo())
    .update(`os-publica:${companyId}:${osId}`)
    .digest("base64url")
    .slice(0, 32);

export function tokenOS(companyId: string, osId: string): string {
  return `${osId}.${assinar(companyId, osId)}`;
}

/** Id da OS do token (assinatura ainda precisa ser conferida com a empresa). */
export function idDoTokenOS(token: string): string | null {
  const [id, sig] = (token ?? "").split(".");
  return id && sig && /^[a-z0-9]{10,40}$/i.test(id) ? id : null;
}

export function tokenOSConfere(token: string, companyId: string, osId: string): boolean {
  const esperado = Buffer.from(tokenOS(companyId, osId));
  const recebido = Buffer.from(token);
  return esperado.length === recebido.length && crypto.timingSafeEqual(esperado, recebido);
}

/** Endereço do site a partir dos headers da requisição (sem a porta interna). */
export function siteBase(h: Headers): string {
  const raw = h.get("x-forwarded-host") ?? h.get("host") ?? "sistemanegocios.com.br";
  if (raw.startsWith("localhost") || raw.startsWith("127.")) return `http://${raw}`;
  return `https://${raw.replace(/:\d+$/, "")}`;
}
