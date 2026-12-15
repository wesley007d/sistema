/**
 * Datas no fuso da loja (Brasília). O servidor da Hostinger roda em UTC
 * (3 h à frente): sem isto, "hoje" virava amanhã depois das 21h e um
 * lançamento com data 15/12 era gravado 15/12 00:00 UTC = 14/12 21:00 aqui,
 * aparecendo no dia anterior. Brasil não tem horário de verão desde 2019,
 * então o deslocamento é fixo em -03:00.
 */
export const FUSO = "America/Sao_Paulo";
const OFFSET = "-03:00";

/** "AAAA-MM-DD" de uma data, no fuso de Brasília. */
export function diaISO(d: Date = new Date()): string {
  // en-CA formata como AAAA-MM-DD
  return d.toLocaleDateString("en-CA", { timeZone: FUSO });
}

/** Hoje ("AAAA-MM-DD") no fuso de Brasília — valor padrão de <input type="date">. */
export function hojeISO(): string {
  return diaISO(new Date());
}

/** 00:00:00.000 de Brasília do dia "AAAA-MM-DD". */
export function inicioDoDia(ymd: string = hojeISO()): Date {
  return new Date(`${ymd}T00:00:00.000${OFFSET}`);
}

/** 23:59:59.999 de Brasília do dia "AAAA-MM-DD". */
export function fimDoDia(ymd: string = hojeISO()): Date {
  return new Date(`${ymd}T23:59:59.999${OFFSET}`);
}

/** Primeiro e último dia ("AAAA-MM-DD") do mês atual, em Brasília. */
export function mesAtualISO(): { de: string; ate: string } {
  const [a, m] = hojeISO().split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return { de: `${a}-${mm}-01`, ate: `${a}-${mm}-${String(ultimo).padStart(2, "0")}` };
}

/**
 * Data/hora a gravar a partir de um <input type="date">.
 * Vazio ou hoje → agora (mantém a hora real e a ordem do extrato).
 * Outro dia → meio-dia de Brasília desse dia (nunca escorrega de dia).
 */
export function dataDoFormulario(ymd: string | null | undefined): Date {
  const s = (ymd ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s === hojeISO()) return new Date();
  return new Date(`${s}T12:00:00${OFFSET}`);
}
