import { Fragment } from "react";
import { can, requireDb } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { FinanceNav } from "@/components/FinanceNav";
import { SubmitButton } from "@/components/SubmitButton";
import { DetalheSaidas } from "@/components/DetalheSaidas";
import { Field, SelectField } from "@/components/Field";
import { money, dateTime } from "@/lib/format";
import { accountBalanceUntil, getDefaultCashAccount } from "@/lib/finance";
import { criarMovimentoCaixa, transferir } from "../actions";
import { CancelarMovimentoForm } from "./CancelarMovimentoForm";
import { classeMovimento, resumirMovimentos } from "@/lib/movimento-caixa";
import { diaISO, fimDoDia, hojeISO, inicioDoDia, mesAtualISO } from "@/lib/fuso";

export const dynamic = "force-dynamic";

export default async function CaixaPage({
  searchParams,
}: {
  searchParams: Promise<{ conta?: string; de?: string; ate?: string }>;
}) {
  const { user, db } = await requireDb();
  const full = can(user, "financeiro");
  await getDefaultCashAccount(user.companyId, db);
  const contas = await db.cashAccount.findMany({
    where: { ativo: true },
    orderBy: { createdAt: "asc" },
  });
  const sp = await searchParams;
  const range = mesAtualISO();
  const contaId = sp.conta && contas.some((c) => c.id === sp.conta) ? sp.conta : contas[0]?.id;
  const de = sp.de || range.de;
  const ate = sp.ate || range.ate;
  const dtDe = inicioDoDia(de);
  const dtAte = fimDoDia(ate);

  const conta = contas.find((c) => c.id === contaId)!;
  const saldoInicial = await accountBalanceUntil(contaId, dtDe, db);

  const movs = await db.cashTransaction.findMany({
    where: { accountId: contaId, data: { gte: dtDe, lte: dtAte } },
    include: { settlement: { select: { formaPagamento: true } } },
    orderBy: [{ data: "asc" }, { createdAt: "asc" }],
  });

  const delta = (m: (typeof movs)[number]) =>
    // sangria, fechamento e troco não mudam o saldo: o dinheiro continua da loja
    m.cancelado || ["SANGRIA", "FECHAMENTO", "SUPRIMENTO"].includes(classeMovimento(m))
      ? 0
      : m.tipo === "ENTRADA"
        ? m.valor
        : -m.valor;
  const linhas = movs.map((m, i) => {
    const saldo = movs
      .slice(0, i + 1)
      .reduce((s, x) => s + delta(x), saldoInicial);
    return { m, saldo: Math.round(saldo * 100) / 100 };
  });
  const total = resumirMovimentos(movs);
  // um bloco por dia, o mais novo em cima
  const dias = new Map<string, typeof linhas>();
  for (const l of [...linhas].reverse()) {
    const dia = diaISO(l.m.data);
    const doDia = dias.get(dia);
    if (doDia) doDia.push(l);
    else dias.set(dia, [l]);
  }
  const hojeInput = hojeISO();

  return (
    <div>
      <PageHeader title="Financeiro" subtitle="Fluxo de caixa" />
      <FinanceNav active="/financeiro/caixa" full={full} />

      <form className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="label">Conta</label>
          <select name="conta" defaultValue={contaId} className="input">
            {contas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">De</label>
          <input type="date" name="de" defaultValue={de} className="input" />
        </div>
        <div>
          <label className="label">Até</label>
          <input type="date" name="ate" defaultValue={ate} className="input" />
        </div>
        <SubmitButton className="btn-ghost">Filtrar</SubmitButton>
      </form>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card
          title="Entradas"
          value={money(total.entradas)}
          sub="tudo que entrou no caixa"
          accent="text-green-700"
        />
        <Card
          title="Saídas"
          value={money(total.saidas)}
          sub={`sangrias ${money(total.sangrias)} + despesas ${money(total.despesas)}`}
          accent="text-red-600"
        />
        <Card
          title="Resultado do período"
          value={money(total.resultado)}
          sub="vendas − despesas (sangria não diminui)"
          accent={total.resultado < 0 ? "text-red-600" : "text-green-700"}
        />
        <Card
          title="Compras de peças"
          value={money(total.compras)}
          sub="investimento: só no saldo final"
        />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Card title="Saldo anterior" value={money(saldoInicial)} sub={`antes de ${de.split("-").reverse().join("/")}`} />
        <Card
          title="Saldo final"
          value={money(saldoInicial + total.saldo)}
          sub="peças compradas, abatidas pelo resultado das vendas"
          accent="text-primary"
        />
      </div>

      <DetalheSaidas movs={movs} titulo="O que saiu no período" />

      <div className="my-6 grid gap-4 lg:grid-cols-2">
        <details className="card p-4">
          <summary className="cursor-pointer font-medium">
            + Lançar movimento (entrada / despesa / compra / sangria / troco)
          </summary>
          <form action={criarMovimentoCaixa} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="accountId" value={contaId} />
            <SelectField
              label="Tipo"
              name="tipo"
              options={[
                { value: "ENTRADA", label: "Entrada de dinheiro" },
                { value: "SAIDA", label: "Saída: despesa / gasto" },
                { value: "COMPRA", label: "Compra de peças (só no saldo final)" },
                { value: "SANGRIA", label: "Saída: sangria (retirada do caixa)" },
                { value: "SUPRIMENTO", label: "Entrada: troco posto no caixa (sangria de entrada)" },
              ]}
            />
            <Field label="Valor" name="valor" type="number" step="0.01" required />
            <Field label="Descrição" name="descricao" required className="sm:col-span-2" />
            <Field label="Categoria" name="categoria" />
            <Field label="Forma de pagamento" name="forma" placeholder="Pix, dinheiro…" />
            <Field label="Data" name="data" type="date" defaultValue={hojeInput} />
            <div className="sm:col-span-2">
              <SubmitButton>Lançar</SubmitButton>
            </div>
          </form>
        </details>

        <details className="card p-4">
          <summary className="cursor-pointer font-medium">
            Transferência entre contas
          </summary>
          <form action={transferir} className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">De</label>
              <select name="origemId" defaultValue={contaId} className="input">
                {contas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Para</label>
              <select name="destinoId" className="input">
                {contas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
            <Field label="Valor" name="valor" type="number" step="0.01" required />
            <Field label="Data" name="data" type="date" defaultValue={hojeInput} />
            <div className="sm:col-span-2">
              <SubmitButton>Transferir</SubmitButton>
            </div>
          </form>
        </details>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="th">Data</th>
              <th className="th">Descrição</th>
              <th className="th">Categoria</th>
              <th className="th">Forma</th>
              <th className="th text-right">Entrada</th>
              <th className="th text-right">Saída</th>
              <th className="th text-right">Compra de peças</th>
              <th className="th text-right">Saldo</th>
              <th className="th"></th>
            </tr>
          </thead>
          <tbody>
            {linhas.length === 0 && (
              <tr>
                <td className="td text-muted" colSpan={9}>
                  Nenhum movimento no período.
                </td>
              </tr>
            )}
            {/* mais recentes em cima; o saldo de cada linha segue calculado na ordem do tempo */}
            {[...dias].map(([dia, doDia]) => {
              const t = resumirMovimentos(doDia.map((l) => l.m));
              return (
                <Fragment key={dia}>
                  <tr className="bg-background">
                    <td className="td font-semibold" colSpan={9}>
                      <span className="mr-4">{dia.split("-").reverse().join("/")}</span>
                      <span className="mr-4 text-green-700">Entrou {money(t.entradas)}</span>
                      <span className="mr-4 text-red-600">Saiu {money(t.saidas)}</span>
                      {t.sangrias > 0 && (
                        <span className="mr-4 font-normal text-amber-700">
                          (sangria {money(t.sangrias)})
                        </span>
                      )}
                      <span className={`mr-4 ${t.resultado < 0 ? "text-red-600" : "text-green-700"}`}>
                        = Resultado do dia {money(t.resultado)}
                      </span>
                      {t.fechamentos > 0 && (
                        <span className="mr-4 font-normal text-muted">
                          Caixa fechado: recolhido {money(t.fechamentos)}
                        </span>
                      )}
                      {t.compras > 0 && (
                        <span className="mr-4 font-normal text-muted">
                          Compras de peças {money(t.compras)}
                        </span>
                      )}
                    </td>
                  </tr>
                {doDia.map(({ m, saldo }) => (
              <tr
                key={m.id}
                className={`hover:bg-background ${m.cancelado ? "opacity-50" : ""}`}
              >
                <td className="td whitespace-nowrap text-muted">{dateTime(m.data)}</td>
                <td className="td">
                  <span className={m.cancelado ? "line-through" : ""}>
                    {textoMovimento(m)}
                  </span>
                  {m.cancelado && (
                    <p className="text-xs text-red-600">
                      Cancelado por {m.canceladoPor}: {m.canceladoMotivo}
                    </p>
                  )}
                </td>
                <td className="td text-muted">
                  {classeMovimento(m) === "FECHAMENTO" ? "Fechamento" : (m.categoria ?? "—")}
                </td>
                <td className="td text-muted">
                  {m.settlement?.formaPagamento ?? m.forma ?? "—"}
                </td>
                <td className="td text-right text-green-700">
                  {!m.cancelado && ["ENTRADA", "SUPRIMENTO"].includes(classeMovimento(m)) ? money(m.valor) : ""}
                </td>
                <td className="td text-right text-red-600">
                  {!m.cancelado && ["SAIDA", "SANGRIA"].includes(classeMovimento(m)) ? money(m.valor) : ""}
                </td>
                <td className="td whitespace-nowrap text-right text-muted">
                  {!m.cancelado && ["COMPRA", "TRANSFERENCIA"].includes(classeMovimento(m))
                    ? `${m.tipo === "ENTRADA" ? "+" : "−"} ${money(m.valor)}`
                    : ""}
                </td>
                <td className="td whitespace-nowrap text-right font-medium">{money(saldo)}</td>
                <td className="td text-right">
                  {m.origem === "MANUAL" && !m.cancelado && (
                    <CancelarMovimentoForm id={m.id} />
                  )}
                </td>
              </tr>
                ))}
                </Fragment>
              );
            })}
            <tr className="bg-background">
              <td className="td text-muted" colSpan={7}>
                Saldo inicial em {de.split("-").reverse().join("/")} — {conta.nome}
              </td>
              <td className="td text-right font-medium">{money(saldoInicial)}</td>
              <td className="td"></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** "Baixa: X" vira "Recebido: X" / "Pago: X", mais fácil de entender. */
function textoMovimento(m: Parameters<typeof classeMovimento>[0] & { valor: number }) {
  if (classeMovimento(m) === "FECHAMENTO")
    return `Fechamento de caixa — recolhido ${money(m.valor)}`;
  return m.descricao.replace(/^Baixa: /, m.tipo === "ENTRADA" ? "Recebido: " : "Pago: ");
}

function Card({
  title,
  value,
  sub,
  accent = "",
}: {
  title: string;
  value: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{title}</p>
      <p className={`mt-2 text-xl font-bold ${accent}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}
