import Link from "next/link";
import { can, requireDb } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { ReportNav } from "@/components/ReportNav";
import { ExportPdfButton } from "@/components/ExportPdfButton";
import { SubmitButton } from "@/components/SubmitButton";
import { date, money } from "@/lib/format";
import {
  FUNCAO_LABEL,
  calcularComissoes,
  intervaloDoMes,
  marcaComissao,
  mesOuAtual,
  nomeMes,
  ultimosMeses,
} from "@/lib/comissao";
import { lancarComissao } from "./actions";

export const dynamic = "force-dynamic";

const pct = (n: number) => `${String(n).replace(".", ",")}%`;

export default async function ComissoesPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const { user, db } = await requireDb();
  const sp = await searchParams;
  const mes = mesOuAtual(sp.mes);
  const { de, ate } = intervaloDoMes(mes);
  const podeLancar = can(user, "financeiro");

  const [resumo, lancados, nCadastrados] = await Promise.all([
    calcularComissoes(db, de, ate),
    db.financialEntry.findMany({
      where: { tipo: "PAGAR", observacao: { startsWith: "comissao:", endsWith: `:${mes}` }, status: { not: "CANCELADO" } },
      select: { observacao: true, status: true },
    }),
    db.colaborador.count(),
  ]);
  const statusLancado = new Map(lancados.map((l) => [l.observacao, l.status]));
  const totalGeral = resumo.reduce((s, r) => s + r.total, 0);

  return (
    <div>
      <PageHeader
        title="Comissões"
        subtitle={`Quanto pagar a cada vendedor e mecânico — ${nomeMes(mes)}`}
        action={<ExportPdfButton href={`/relatorios/comissoes/imprimir?mes=${mes}`} />}
      />
      <ReportNav active="/relatorios/comissoes" />

      <div className="mb-4 flex flex-wrap gap-2">
        {ultimosMeses(7).map((m) => (
          <Link
            key={m}
            href={`/relatorios/comissoes?mes=${m}`}
            className={`badge px-3 py-1 ${m === mes ? "bg-primary text-white" : "bg-background text-muted hover:text-foreground"}`}
          >
            {nomeMes(m)}
          </Link>
        ))}
      </div>

      {nCadastrados === 0 ? (
        <div className="card p-6 text-sm">
          <p className="mb-2 font-medium">Nenhum vendedor ou mecânico cadastrado ainda.</p>
          <p className="text-muted">
            Cadastre em{" "}
            <Link href="/configuracoes/vendedores" className="text-primary underline">
              Configurações → Vendedores e mecânicos
            </Link>{" "}
            com o código e o % de cada um. Depois, escolha o vendedor no PDV e o mecânico
            na linha de serviço ou na OS — no fim do mês o valor aparece aqui.
          </p>
        </div>
      ) : (
        <>
          <section className="card mb-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="th">Cód.</th>
                  <th className="th">Nome</th>
                  <th className="th text-right">Peças vendidas</th>
                  <th className="th text-right">Comissão peças</th>
                  <th className="th text-right">Mão de obra</th>
                  <th className="th text-right">Comissão mão de obra</th>
                  <th className="th text-right">Total a pagar</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody>
                {resumo.map((r) => {
                  const st = statusLancado.get(marcaComissao(r.colaborador.id, mes));
                  return (
                    <tr key={r.colaborador.id}>
                      <td className="td font-mono">{r.colaborador.codigo}</td>
                      <td className="td">
                        <span className="font-medium">{r.colaborador.nome}</span>
                        <span className="block text-xs text-muted">
                          {FUNCAO_LABEL[r.colaborador.funcao] ?? r.colaborador.funcao}
                          {!r.colaborador.ativo && " · inativo"}
                        </span>
                      </td>
                      <td className="td text-right">{money(r.basePecas)}</td>
                      <td className="td text-right">
                        {money(r.comissaoPecas)}
                        {r.colaborador.comissaoPecas > 0 && (
                          <span className="block text-xs text-muted">{pct(r.colaborador.comissaoPecas)}</span>
                        )}
                      </td>
                      <td className="td text-right">{money(r.baseServicos)}</td>
                      <td className="td text-right">
                        {money(r.comissaoServicos)}
                        {r.colaborador.comissaoServicos > 0 && (
                          <span className="block text-xs text-muted">{pct(r.colaborador.comissaoServicos)}</span>
                        )}
                      </td>
                      <td className="td text-right text-base font-bold">{money(r.total)}</td>
                      <td className="td text-right">
                        {st ? (
                          <Link href="/financeiro/titulos?tipo=PAGAR" className="badge bg-green-100 text-green-700">
                            {st === "PAGO" ? "Pago" : "No contas a pagar"}
                          </Link>
                        ) : podeLancar && r.total > 0 ? (
                          <form action={lancarComissao.bind(null, r.colaborador.id, mes)}>
                            <SubmitButton className="btn-ghost text-xs">Lançar no contas a pagar</SubmitButton>
                          </form>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td className="td font-bold" colSpan={6}>Total do mês</td>
                  <td className="td text-right text-base font-bold">{money(totalGeral)}</td>
                  <td className="td"></td>
                </tr>
              </tfoot>
            </table>
          </section>

          <h2 className="mb-2 font-semibold">Detalhe por pessoa</h2>
          <div className="space-y-3">
            {resumo.filter((r) => r.linhas.length > 0).length === 0 && (
              <p className="text-sm text-muted">
                Nenhuma venda ou OS com vendedor/mecânico neste mês.
              </p>
            )}
            {resumo
              .filter((r) => r.linhas.length > 0)
              .map((r) => (
                <details key={r.colaborador.id} className="card">
                  <summary className="cursor-pointer px-4 py-3 text-sm">
                    <span className="font-mono text-muted">#{r.colaborador.codigo}</span>{" "}
                    <span className="font-medium">{r.colaborador.nome}</span> — {r.linhas.length}{" "}
                    lançamento(s) · <strong>{money(r.total)}</strong>
                  </summary>
                  <div className="overflow-x-auto border-t border-border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr>
                          <th className="th">Data</th>
                          <th className="th">Origem</th>
                          <th className="th">Cliente</th>
                          <th className="th">Tipo</th>
                          <th className="th text-right">Valor</th>
                          <th className="th text-right">%</th>
                          <th className="th text-right">Comissão</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.linhas.map((l, i) => (
                          <tr key={i}>
                            <td className="td">{date(l.data)}</td>
                            <td className="td">
                              <Link
                                href={l.origem === "VENDA" ? `/vendas/${l.refId}` : `/ordens-servico/${l.refId}`}
                                className="text-primary"
                              >
                                {l.origem === "VENDA" ? "Venda" : "OS"} nº {l.numero}
                              </Link>
                            </td>
                            <td className="td">{l.cliente ?? "Consumidor"}</td>
                            <td className="td">{l.tipo === "PECAS" ? "Peças" : "Mão de obra"}</td>
                            <td className="td text-right">{money(l.base)}</td>
                            <td className="td text-right">{pct(l.pct)}</td>
                            <td className="td text-right font-medium">{money(l.comissao)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              ))}
          </div>

          <p className="mt-6 text-xs text-muted">
            Conta só vendas finalizadas e OS concluídas/entregues do mês (canceladas saem
            sozinhas). Vendedor: % sobre as peças da venda. Mecânico: % sobre a mão de obra.
            O desconto geral da venda/OS é descontado proporcionalmente. Vendas feitas antes
            do cadastro (sem vendedor escolhido) não entram. Os % são os do{" "}
            <Link href="/configuracoes/vendedores" className="text-primary underline">cadastro</Link>.
          </p>
        </>
      )}
    </div>
  );
}
