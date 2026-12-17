import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requireDb } from "@/lib/auth";
import { cobrancaDaOS } from "@/lib/os-caixa";
import { PageHeader } from "@/components/PageHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { ConfirmButton } from "@/components/ConfirmButton";
import { money, date, dateTime } from "@/lib/format";
import { OSStatusBadge, OS_FLUXO } from "../OSStatusBadge";
import { StatusBadge } from "../../notas/StatusBadge";
import { OSEditor } from "./OSEditor";
import { CancelarOSForm } from "./CancelarOSForm";
import { EscolherCliente } from "@/components/EscolherCliente";
import { linkWhatsapp, numeroWhatsapp } from "@/lib/whatsapp-orcamento";
import { FolhaOS } from "@/components/FolhaOS";
import { EnviarImagemWhatsapp } from "@/components/EnviarImagemWhatsapp";
import {
  deleteServiceOrder,
  faturarOS,
  mandarOSParaCaixa,
  saveServiceOrder,
  setOSCliente,
  setOSStatus,
  tirarOSDoCaixa,
} from "../actions";

export const dynamic = "force-dynamic";

export default async function OSDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user, db } = await requireDb();
  const { id } = await params;
  const [os, clientes, produtos, servicos] = await Promise.all([
    db.serviceOrder.findUnique({
      where: { id },
      include: {
        partner: true,
        vehicle: true,
        items: true,
        invoices: { orderBy: { createdAt: "desc" } },
        financialEntries: { orderBy: { createdAt: "desc" } },
      },
    }),
    db.partner.findMany({
      where: { ativo: true, tipo: { in: ["CLIENTE", "AMBOS"] } },
      orderBy: { nome: "asc" },
    }),
    db.product.findMany({ where: { ativo: true }, orderBy: { nome: "asc" } }),
    db.service.findMany({ where: { ativo: true }, orderBy: { nome: "asc" } }),
  ]);
  if (!os) notFound();

  const empresa = await db.company.findUnique({
    where: { id: user.companyId },
  });
  const numeroCliente = numeroWhatsapp(os.partner?.celular, os.partner?.telefone);
  const tituloOS = os.status === "ORCAMENTO" ? "o seu orçamento" : "a sua ordem de serviço";
  const primeiroNome = os.partner?.nome?.trim().split(/\s+/)[0];
  // texto que já fica escrito na conversa (no jeito Ctrl+V)
  const textoImagem = `${primeiroNome ? `Olá, ${primeiroNome}! ` : ""}Segue ${tituloOS} nº ${os.numero}.`;

  const vehicles = os.partnerId
    ? await db.vehicle.findMany({ where: { partnerId: os.partnerId } })
    : [];

  const { titulo: cobranca, naFila } = cobrancaDaOS(os.financialEntries);
  const faltaPagar = cobranca ? cobranca.valor - cobranca.valorPago : 0;
  const pronta = ["CONCLUIDA", "ENTREGUE"].includes(os.status);
  const podeMandarCaixa = pronta && !cobranca && os.total > 0;
  const operaCaixa = can(user, "vendas");
  const proximas = OS_FLUXO[os.status] ?? [];
  // OS entregue: só o administrador cancela (ex.: teste ou entrega desfeita)
  const podeCancelar =
    os.status !== "CANCELADA" &&
    (os.status !== "ENTREGUE" || user.role === "ADMIN");
  const ultimaObs =
    (os.observacao ?? "").split("\n").filter(Boolean).pop() ?? null;
  const temServicos = os.items.some((i) => i.tipo === "SERVICO");
  const temPecas = os.items.some((i) => i.tipo === "PECA");
  const jaFaturouNfse = os.invoices.some(
    (n) => n.tipo === "NFSE" && n.status !== "CANCELADA",
  );
  const jaFaturouNfe = os.invoices.some(
    (n) => n.tipo === "NFE" && n.status !== "CANCELADA",
  );
  const podeFaturar =
    ["CONCLUIDA", "ENTREGUE"].includes(os.status) &&
    ((temServicos && !jaFaturouNfse) || (temPecas && !jaFaturouNfe));

  return (
    <div>
      {/* folha igual à impressão, fora da tela: é ela que vira a imagem do WhatsApp */}
      <div aria-hidden className="pointer-events-none fixed top-0 -left-[10000px] w-[800px]">
        <div id="folha-os-imagem" className="bg-white">
          <FolhaOS os={os} company={empresa} />
        </div>
      </div>
      <PageHeader
        title={`OS nº ${os.numero}`}
        subtitle={
          os.partner
            ? `${os.partner.nome}${
                os.vehicle
                  ? ` · ${[os.vehicle.marca, os.vehicle.modelo, os.vehicle.placa]
                      .filter(Boolean)
                      .join(" ")}`
                  : ""
              }`
            : "Sem cliente definido"
        }
        action={
          <div className="flex flex-wrap gap-2">
            <a
              href={`/ordens-servico/${os.id}/imprimir`}
              target="_blank"
              className="btn-ghost"
            >
              Imprimir
            </a>
            <EnviarImagemWhatsapp
              alvoId="folha-os-imagem"
              nomeArquivo={`OS-${os.numero}.png`}
              linkConversa={linkWhatsapp(textoImagem, numeroCliente)}
            />
            {podeMandarCaixa && (
              <form action={mandarOSParaCaixa.bind(null, id)}>
                <SubmitButton>💰 Mandar para o caixa</SubmitButton>
              </form>
            )}
            {proximas.map((t) => (
              <form key={t.to} action={setOSStatus.bind(null, id, t.to)}>
                <SubmitButton
                  className={
                    t.to === "CANCELADA"
                      ? "btn-danger"
                      : podeMandarCaixa
                        ? "btn-ghost"
                        : "btn-primary"
                  }
                >
                  {t.label}
                </SubmitButton>
              </form>
            ))}
          </div>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <OSStatusBadge status={os.status} />
        <span className="text-xs text-muted">Aberta em {dateTime(os.createdAt)}</span>
        {os.concluidaEm && (
          <span className="text-xs text-muted">
            Concluída em {dateTime(os.concluidaEm)}
          </span>
        )}
        {os.pecasBaixadas && (
          <span className="badge bg-amber-100 text-amber-700">
            peças baixadas do estoque
          </span>
        )}
      </div>

      {os.status === "CANCELADA" && (
        <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <b>OS cancelada.</b>
          {ultimaObs ? ` ${ultimaObs}` : ""} O registro fica salvo para
          conferência.
        </div>
      )}

      {podeCancelar && (
        <section className="card mb-6 p-4">
          <CancelarOSForm id={id} valorPago={cobranca?.valorPago ?? 0} />
        </section>
      )}

      {os.status === "ORCAMENTO" && (
        <section className="card mb-6 p-4">
          <form
            action={setOSCliente.bind(null, id)}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="min-w-64 flex-1">
              <label className="label">Cliente da OS</label>
              <EscolherCliente
                inicial={os.partnerId}
                clientes={clientes.map((c) => ({
                id: c.id,
                nome: c.nome,
                nomeFantasia: c.nomeFantasia,
                cpfCnpj: c.cpfCnpj,
                celular: c.celular,
                telefone: c.telefone,
              }))}
              />
            </div>
            <SubmitButton className="btn-ghost">Definir cliente</SubmitButton>
            <Link href="/parceiros/novo" className="text-xs text-primary">
              cadastrar cliente
            </Link>
          </form>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div>
          <OSEditor
            action={saveServiceOrder.bind(null, id)}
            podeAlterarPreco={user.role === "ADMIN"}
            os={{
              status: os.status,
              tecnico: os.tecnico,
              descricaoProblema: os.descricaoProblema,
              diagnostico: os.diagnostico,
              kmEntrada: os.kmEntrada,
              previsaoEntrega: os.previsaoEntrega
                ? os.previsaoEntrega.toISOString()
                : null,
              observacao: os.observacao,
              desconto: os.desconto,
              vehicleId: os.vehicleId,
              temCliente: !!os.partnerId,
              items: os.items.map((i) => ({
                tipo: i.tipo,
                productId: i.productId,
                serviceId: i.serviceId,
                descricao: i.descricao,
                quantidade: i.quantidade,
                precoUnit: i.precoUnit,
                desconto: i.desconto,
              })),
            }}
            vehicles={vehicles.map((v) => ({
              id: v.id,
              label: [v.marca, v.modelo, v.placa ? `(${v.placa})` : "", v.ano]
                .filter(Boolean)
                .join(" "),
            }))}
            produtos={produtos.map((p) => ({
              id: p.id,
              sku: p.sku,
              nome: p.nome,
              precoVenda: p.precoVenda,
              estoque: p.estoque,
              unidade: p.unidade,
              marca: p.marca,
              codigoBarras: p.codigoBarras,
            }))}
            servicos={servicos.map((s) => ({
              id: s.id,
              codigo: s.codigo,
              nome: s.nome,
              preco: s.preco,
            }))}
          />
        </div>

        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Resumo</h2>
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Peças</span>
                <span>{money(os.totalPecas)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Serviços</span>
                <span>{money(os.totalServicos)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Desconto</span>
                <span>- {money(os.desconto)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-1 text-base font-bold">
                <span>Total</span>
                <span>{money(os.total)}</span>
              </div>
            </dl>
          </section>

          {pronta && (
            <section className="card space-y-3 p-5 text-sm">
              <h2 className="text-base font-semibold">Pagamento</h2>
              {!cobranca ? (
                podeMandarCaixa ? (
                  <>
                    <p className="text-muted">
                      O cliente ainda não pagou. Mande para o caixa receber.
                    </p>
                    <form action={mandarOSParaCaixa.bind(null, id)}>
                      <SubmitButton className="btn-primary w-full">
                        💰 Mandar para o caixa
                      </SubmitButton>
                    </form>
                  </>
                ) : (
                  <p className="text-muted">OS sem valor a receber.</p>
                )
              ) : naFila ? (
                <>
                  <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                    Aguardando o caixa receber <b>{money(faltaPagar)}</b>.
                  </p>
                  {operaCaixa && (
                    <Link href={`/caixa?os=${cobranca.id}`} className="btn-primary w-full">
                      Receber agora
                    </Link>
                  )}
                  {cobranca.status === "ABERTO" && (
                    <form action={tirarOSDoCaixa.bind(null, id)}>
                      <SubmitButton className="btn-ghost w-full">Tirar do caixa</SubmitButton>
                    </form>
                  )}
                </>
              ) : (
                <>
                  {cobranca.valorPago > 0.001 && (
                    <p className="rounded-md border border-green-300 bg-green-50 px-3 py-2 text-green-800">
                      <b>Pago {money(cobranca.valorPago)}</b>
                      {cobranca.formaPagamento ? ` · ${cobranca.formaPagamento}` : ""}
                    </p>
                  )}
                  {faltaPagar > 0.009 && (
                    <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                      Falta pagar <b>{money(faltaPagar)}</b> até {date(cobranca.vencimento)}{" "}
                      ({cobranca.formaPagamento}).
                    </p>
                  )}
                </>
              )}
            </section>
          )}

          {pronta && (
            <section className="card p-5">
              <h2 className="mb-3 font-semibold">Faturar</h2>
              {podeFaturar ? (
                <form action={faturarOS.bind(null, id)} className="space-y-2 text-sm">
                  {temServicos && !jaFaturouNfse && (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="gerarNfse" value="1" defaultChecked />
                      Gerar NFS-e (serviços)
                    </label>
                  )}
                  {temPecas && !jaFaturouNfe && (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="gerarNfe" value="1" defaultChecked />
                      Gerar NF-e (peças)
                    </label>
                  )}
                  <SubmitButton className="btn-primary w-full">
                    Gerar nota(s)
                  </SubmitButton>
                  <p className="text-xs text-muted">
                    As notas são criadas como rascunho e vinculadas à OS. Emita na
                    tela da nota.
                  </p>
                </form>
              ) : (
                <p className="text-sm text-muted">Nada a faturar no momento.</p>
              )}
            </section>
          )}

          {os.invoices.length > 0 && (
            <section className="card p-5">
              <h2 className="mb-3 font-semibold">Notas da OS</h2>
              <div className="space-y-2 text-sm">
                {os.invoices.map((n) => (
                  <Link
                    key={n.id}
                    href={`/notas/${n.id}`}
                    className="flex items-center justify-between rounded-md border border-border px-3 py-2 hover:bg-background"
                  >
                    <span>
                      {n.tipo} nº {n.numero}
                    </span>
                    <StatusBadge status={n.status} />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {["ORCAMENTO", "CANCELADA"].includes(os.status) &&
            os.invoices.every((n) => n.status === "CANCELADA") && (
              <form action={deleteServiceOrder.bind(null, id)}>
                <ConfirmButton message="Excluir esta OS?" className="btn-danger w-full">
                  Excluir OS
                </ConfirmButton>
              </form>
            )}
        </aside>
      </div>

      <div className="mt-6">
        <Link href="/ordens-servico" className="text-sm text-primary">
          ← voltar para ordens de serviço
        </Link>
      </div>
    </div>
  );
}
