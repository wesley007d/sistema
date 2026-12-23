import { diaISO, inicioDoDia } from "@/lib/fuso";

/**
 * Juros de atraso da conta a receber (Configurações → % ao mês).
 * Juros simples, proporcional aos dias: saldo × % ao mês × dias ÷ 30.
 * Conta a partir do dia seguinte ao vencimento (ou de quando os juros já foram
 * somados no valor, em recebimento parcial anterior), até hoje.
 */
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface JurosCalc {
  dias: number;
  valor: number;
  pct: number;
}

export function calcularJuros(
  titulo: {
    tipo: string;
    status: string;
    valor: number;
    valorPago: number;
    vencimento: Date;
    jurosAte: Date | null;
  },
  pctMes: number,
  hoje: Date = new Date(),
): JurosCalc {
  const nada = { dias: 0, valor: 0, pct: pctMes };
  if (titulo.tipo !== "RECEBER" || !(pctMes > 0)) return nada;
  if (titulo.status !== "ABERTO" && titulo.status !== "PARCIAL") return nada;
  const saldo = r2(titulo.valor - titulo.valorPago);
  if (saldo <= 0.004) return nada;
  // compara dias de calendário em Brasília
  const desde = titulo.jurosAte && titulo.jurosAte > titulo.vencimento ? titulo.jurosAte : titulo.vencimento;
  const dias = Math.round(
    (inicioDoDia(diaISO(hoje)).getTime() - inicioDoDia(diaISO(desde)).getTime()) / 864e5,
  );
  if (dias <= 0) return nada;
  return { dias, valor: r2((saldo * pctMes * dias) / 100 / 30), pct: pctMes };
}
