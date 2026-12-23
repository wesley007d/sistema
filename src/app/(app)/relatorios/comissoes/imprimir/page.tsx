import { requireDb } from "@/lib/auth";
import { date, money } from "@/lib/format";
import { ReportPrintLayout, ReportPrintSection } from "@/components/ReportPrintLayout";
import { calcularComissoes, intervaloDoMes, mesOuAtual, nomeMes } from "@/lib/comissao";

export const dynamic = "force-dynamic";

export default async function ImprimirComissoesPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const { user, db } = await requireDb();
  const mes = mesOuAtual((await searchParams).mes);
  const { de, ate } = intervaloDoMes(mes);
  const [resumo, company] = await Promise.all([
    calcularComissoes(db, de, ate),
    db.company.findUnique({ where: { id: user.companyId } }),
  ]);
  const comValor = resumo.filter((r) => r.linhas.length > 0);
  const cel = "border border-black p-1";

  return (
    <ReportPrintLayout empresa={company} titulo="Comissões" subtitulo={nomeMes(mes)}>
      <ReportPrintSection titulo="Resumo">
        <table className="w-full border-collapse border border-black">
          <thead>
            <tr className="bg-gray-100">
              <th className={`${cel} text-left`}>Cód.</th>
              <th className={`${cel} text-left`}>Nome</th>
              <th className={`${cel} text-right`}>Peças</th>
              <th className={`${cel} text-right`}>Com. peças</th>
              <th className={`${cel} text-right`}>Mão de obra</th>
              <th className={`${cel} text-right`}>Com. M.O.</th>
              <th className={`${cel} text-right`}>Total</th>
            </tr>
          </thead>
          <tbody>
            {comValor.length === 0 && (
              <tr>
                <td className={cel} colSpan={7}>Sem comissões no mês.</td>
              </tr>
            )}
            {comValor.map((r) => (
              <tr key={r.colaborador.id}>
                <td className={cel}>{r.colaborador.codigo}</td>
                <td className={cel}>{r.colaborador.nome}</td>
                <td className={`${cel} text-right`}>{money(r.basePecas)}</td>
                <td className={`${cel} text-right`}>{money(r.comissaoPecas)}</td>
                <td className={`${cel} text-right`}>{money(r.baseServicos)}</td>
                <td className={`${cel} text-right`}>{money(r.comissaoServicos)}</td>
                <td className={`${cel} text-right font-bold`}>{money(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportPrintSection>

      {comValor.map((r) => (
        <ReportPrintSection key={r.colaborador.id} titulo={`${r.colaborador.codigo} — ${r.colaborador.nome}`}>
          <table className="w-full border-collapse border border-black">
            <thead>
              <tr className="bg-gray-100">
                <th className={`${cel} text-left`}>Data</th>
                <th className={`${cel} text-left`}>Origem</th>
                <th className={`${cel} text-left`}>Tipo</th>
                <th className={`${cel} text-right`}>Valor</th>
                <th className={`${cel} text-right`}>%</th>
                <th className={`${cel} text-right`}>Comissão</th>
              </tr>
            </thead>
            <tbody>
              {r.linhas.map((l, i) => (
                <tr key={i}>
                  <td className={cel}>{date(l.data)}</td>
                  <td className={cel}>{l.origem === "VENDA" ? "Venda" : "OS"} nº {l.numero}</td>
                  <td className={cel}>{l.tipo === "PECAS" ? "Peças" : "Mão de obra"}</td>
                  <td className={`${cel} text-right`}>{money(l.base)}</td>
                  <td className={`${cel} text-right`}>{String(l.pct).replace(".", ",")}%</td>
                  <td className={`${cel} text-right`}>{money(l.comissao)}</td>
                </tr>
              ))}
              <tr>
                <td className={`${cel} font-bold`} colSpan={5}>Total a pagar</td>
                <td className={`${cel} text-right font-bold`}>{money(r.total)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-6">Recebi o valor acima: ______________________________ {r.colaborador.nome}</p>
        </ReportPrintSection>
      ))}
    </ReportPrintLayout>
  );
}
