/**
 * Pix "copia e cola" (BR Code estático, padrão EMV do Banco Central).
 * O mesmo texto vira o QR Code que o cliente lê no app do banco.
 */

function tlv(id: string, valor: string): string {
  return `${id}${String(valor.length).padStart(2, "0")}${valor}`;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), como exige o BR Code. */
export function crc16(texto: string): string {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Sem acento, só caracteres simples, em maiúsculas e no tamanho máximo do campo. */
function limpa(texto: string, max: number): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .toUpperCase()
    .trim()
    .slice(0, max);
}

export interface DadosPix {
  chave: string;
  /** Nome de quem recebe (nome da loja). */
  nome: string;
  cidade: string;
  /** Em reais. Sem valor (ou 0), o cliente digita o valor no app. */
  valor?: number;
  /** Identificador da cobrança (letras/números, até 25). */
  txid?: string;
}

export function brCodePix({ chave, nome, cidade, valor, txid }: DadosPix): string {
  const conta = tlv("00", "br.gov.bcb.pix") + tlv("01", chave.trim());
  const id = txid ? txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) : "";
  const corpo =
    tlv("00", "01") +
    tlv("26", conta) +
    tlv("52", "0000") +
    tlv("53", "986") +
    (valor && valor > 0 ? tlv("54", valor.toFixed(2)) : "") +
    tlv("58", "BR") +
    tlv("59", limpa(nome, 25) || "LOJA") +
    tlv("60", limpa(cidade, 15) || "BRASIL") +
    tlv("62", tlv("05", id || "***")) +
    "6304";
  return corpo + crc16(corpo);
}
