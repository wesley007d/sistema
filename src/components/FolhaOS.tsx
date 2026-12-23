import type { Company, FinancialEntry, Partner, ServiceOrder, ServiceOrderItem, Vehicle } from "@prisma/client";
import { money, dateTime, date } from "@/lib/format";
import { cobrancaDaOS } from "@/lib/os-caixa";

export type OSCompleta = ServiceOrder & {
  partner: Partner | null;
  vehicle: Vehicle | null;
  items: ServiceOrderItem[];
};

/** Folha da OS do jeito que sai na impressão (usada na impressão e no link do cliente). */
export function FolhaOS({
  os,
  company,
  titulos = [],
}: {
  os: OSCompleta;
  company: Company | null;
  /** títulos a receber da OS: com pagamento feito, a folha mostra como foi pago */
  titulos?: FinancialEntry[];
}) {
  const { titulo, naFila } = cobrancaDaOS(titulos);
  const pagamento = titulo && !naFila ? titulo : null;
  const falta = pagamento ? pagamento.valor - pagamento.valorPago : 0;
  const pecas = os.items.filter((i) => i.tipo === "PECA");
  const servicos = os.items.filter((i) => i.tipo === "SERVICO");
  const rascunho = os.status === "ORCAMENTO";

  return (
    <div className="mx-auto max-w-3xl bg-white p-4 text-[13px] sm:p-8 text-black">
      <div className="mb-4 flex items-start justify-between gap-4 border-b-2 border-black pb-3">
        <div className="flex items-start gap-3">
          {company?.logoUrl && (
            // logo da loja (Configurações → Aparência); sai na impressão, no link e na foto do WhatsApp
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={company.logoUrl}
              alt=""
              className="block max-h-20 w-auto max-w-[9rem] shrink-0 object-contain"
            />
          )}
          <div>
          <h1 className="text-lg font-bold">{company?.razaoSocial}</h1>
          <p>{company?.nomeFantasia}</p>
          <p>CNPJ: {company?.cnpj}</p>
          <p>
            {company?.logradouro}, {company?.numero} — {company?.municipio}/
            {company?.uf} — Tel: {company?.telefone}
          </p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-bold">
            {rascunho ? "ORÇAMENTO" : "ORDEM DE SERVIÇO"}
          </p>
          <p>Nº {os.numero}</p>
          <p>Abertura: {dateTime(os.createdAt)}</p>
          <p>Status: {os.status}</p>
        </div>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2">
        <div className="border border-black p-2">
          <p className="font-bold">CLIENTE</p>
          <p>{os.partner?.nome ?? "Não identificado"}</p>
          <p>{os.partner?.cpfCnpj}</p>
          <p>{os.partner?.telefone ?? os.partner?.celular}</p>
        </div>
        <div className="border border-black p-2">
          <p className="font-bold">VEÍCULO</p>
          <p>
            {[os.vehicle?.marca, os.vehicle?.modelo, os.vehicle?.ano]
              .filter(Boolean)
              .join(" ") || "—"}
          </p>
          <p>Placa: {os.vehicle?.placa ?? "—"} · Cor: {os.vehicle?.cor ?? "—"}</p>
          <p>KM entrada: {os.kmEntrada ?? "—"}</p>
        </div>
      </div>

      <div className="mb-3 border border-black p-2">
        <p>
          <b>Problema relatado:</b> {os.descricaoProblema ?? "—"}
        </p>
        <p>
          <b>Diagnóstico:</b> {os.diagnostico ?? "—"}
        </p>
        <p>
          <b>Técnico:</b> {os.tecnico ?? "—"} · <b>Previsão:</b>{" "}
          {os.previsaoEntrega ? date(os.previsaoEntrega) : "—"}
        </p>
      </div>

      {[
        { titulo: "SERVIÇOS", list: servicos },
        { titulo: "PEÇAS", list: pecas },
      ].map(
        (grp) =>
          grp.list.length > 0 && (
            <table
              key={grp.titulo}
              className="mb-3 w-full border-collapse border border-black"
            >
              <thead>
                <tr className="bg-gray-100 text-left">
                  <th className="border border-black p-1" colSpan={4}>
                    {grp.titulo}
                  </th>
                </tr>
                <tr className="text-left">
                  <th className="border border-black p-1">Descrição</th>
                  <th className="border border-black p-1 text-right">Qtd</th>
                  <th className="border border-black p-1 text-right">Unit.</th>
                  <th className="border border-black p-1 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {grp.list.map((it) => (
                  <tr key={it.id}>
                    <td className="border border-black p-1">{it.descricao}</td>
                    <td className="border border-black p-1 text-right">
                      {it.quantidade}
                    </td>
                    <td className="border border-black p-1 text-right">
                      {money(it.precoUnit)}
                    </td>
                    <td className="border border-black p-1 text-right">
                      {money(it.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ),
      )}

      <div className="ml-auto w-64">
        <div className="flex justify-between">
          <span>Peças</span>
          <span>{money(os.totalPecas)}</span>
        </div>
        <div className="flex justify-between">
          <span>Serviços</span>
          <span>{money(os.totalServicos)}</span>
        </div>
        <div className="flex justify-between">
          <span>Desconto</span>
          <span>- {money(os.desconto)}</span>
        </div>
        <div className="flex justify-between border-t border-black pt-1 font-bold">
          <span>TOTAL</span>
          <span>{money(os.total)}</span>
        </div>
      </div>

      {pagamento && (
        <div className="mt-3 border border-black p-2">
          <p>
            <b>Pagamento:</b> {pagamento.formaPagamento ?? "recebido"} · pago{" "}
            {money(pagamento.valorPago)}
          </p>
          {falta > 0.009 && (
            <p>
              Reconheço os serviços e peças acima e me comprometo a pagar o valor de{" "}
              <b>{money(falta)}</b> no crediário até <b>{date(pagamento.vencimento)}</b>.
              {" "}Nome: {os.partner?.nome ?? "______________________"} · CPF:{" "}
              {os.partner?.cpfCnpj?.trim() || "______________________"}
            </p>
          )}
        </div>
      )}

      <div className="mt-12 flex justify-between">
        <div className="w-64 border-t border-black pt-1 text-center">
          Assinatura do cliente
        </div>
        <div className="w-64 border-t border-black pt-1 text-center">
          Responsável técnico
        </div>
      </div>

    </div>
  );
}
