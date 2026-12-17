import Link from "next/link";
import { requireDb } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { money, date } from "@/lib/format";
import { cobrancaDaOS } from "@/lib/os-caixa";
import { OSStatusBadge } from "./OSStatusBadge";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteServiceOrder } from "./actions";
import { LinhaLink } from "@/components/LinhaLink";
import { BuscaAoDigitar } from "@/components/BuscaAoDigitar";

export const dynamic = "force-dynamic";

/** Situação do pagamento ao lado do status (só depois do serviço pronto). */
function BadgePagamento({
  status,
  titulos,
}: {
  status: string;
  titulos: { status: string; formaPagamento: string | null }[];
}) {
  if (!["CONCLUIDA", "ENTREGUE"].includes(status)) return null;
  const { titulo, naFila } = cobrancaDaOS(titulos);
  const [texto, cls] = !titulo
    ? ["falta cobrar", "bg-red-100 text-red-700"]
    : naFila
      ? ["no caixa", "bg-amber-100 text-amber-700"]
      : titulo.status === "PAGO"
        ? ["paga", "bg-green-100 text-green-700"]
        : ["a receber", "bg-amber-100 text-amber-700"];
  return <span className={`badge ml-1 ${cls}`}>{texto}</span>;
}

export default async function OrdensServicoPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { db } = await requireDb();
  const { status, q = "" } = await searchParams;
  const termo = q.trim();
  // busca pelo cliente (nome, CPF, telefone), placa/modelo do veículo ou nº da OS
  const busca = termo
    ? {
        AND: termo
          .split(/\s+/)
          .slice(0, 6)
          .map((p) => ({
            OR: [
              { partner: { nome: { contains: p, mode: "insensitive" as const } } },
              { partner: { cpfCnpj: { contains: p } } },
              { partner: { celular: { contains: p } } },
              { partner: { telefone: { contains: p } } },
              { vehicle: { placa: { contains: p, mode: "insensitive" as const } } },
              { vehicle: { modelo: { contains: p, mode: "insensitive" as const } } },
              ...(/^\d+$/.test(p) && Number(p) < 2_000_000_000 ? [{ numero: Number(p) }] : []),
            ],
          })),
      }
    : {};
  const ordens = await db.serviceOrder.findMany({
    where: { ...(status ? { status } : {}), ...busca },
    include: {
      partner: true,
      vehicle: true,
      invoices: { select: { status: true } },
      financialEntries: { select: { status: true, formaPagamento: true } },
      _count: { select: { items: true } },
    },
    orderBy: { numero: "desc" },
    take: 200,
  });

  const filtros = [
    { label: "Todas", value: "" },
    { label: "Orçamento", value: "ORCAMENTO" },
    { label: "Aprovada", value: "APROVADA" },
    { label: "Em execução", value: "EM_EXECUCAO" },
    { label: "Concluída", value: "CONCLUIDA" },
    { label: "Entregue", value: "ENTREGUE" },
    { label: "Cancelada", value: "CANCELADA" },
  ];

  return (
    <div>
      <PageHeader
        title="Ordens de Serviço"
        subtitle={`${ordens.length} OS`}
        action={{ href: "/ordens-servico/nova", label: "+ Nova OS" }}
      />

      <div className="mb-3">
        <BuscaAoDigitar placeholder="Buscar pelo cliente, telefone, placa ou nº da OS…" />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {filtros.map((f) => (
          <Link
            key={f.value}
            href={`/ordens-servico?${new URLSearchParams({
              ...(f.value ? { status: f.value } : {}),
              ...(termo ? { q: termo } : {}),
            })}`}
            className={`badge border ${
              (status ?? "") === f.value
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-surface text-muted"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="th">Nº</th>
              <th className="th">Cliente</th>
              <th className="th">Veículo</th>
              <th className="th">Abertura</th>
              <th className="th text-right">Itens</th>
              <th className="th text-right">Total</th>
              <th className="th">Status</th>
              <th className="th"></th>
            </tr>
          </thead>
          <tbody>
            {ordens.length === 0 && (
              <tr>
                <td className="td text-muted" colSpan={8}>
                  {termo ? `Nenhuma OS encontrada para "${termo}". ` : "Nenhuma OS. "}
                  <Link href="/ordens-servico/nova" className="text-primary">
                    Abrir a primeira
                  </Link>
                </td>
              </tr>
            )}
            {ordens.map((os) => (
              <LinhaLink
                key={os.id}
                href={`/ordens-servico/${os.id}`}
                className="hover:bg-background"
              >
                <td className="td">
                  <Link
                    href={`/ordens-servico/${os.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {os.numero}
                  </Link>
                </td>
                <td className="td font-medium">{os.partner?.nome ?? "—"}</td>
                <td className="td text-muted">
                  {os.vehicle
                    ? `${os.vehicle.marca ?? ""} ${os.vehicle.modelo ?? ""} ${
                        os.vehicle.placa ? `(${os.vehicle.placa})` : ""
                      }`.trim()
                    : "—"}
                </td>
                <td className="td text-muted">{date(os.createdAt)}</td>
                <td className="td text-right">{os._count.items}</td>
                <td className="td text-right font-medium">{money(os.total)}</td>
                <td className="td">
                  <OSStatusBadge status={os.status} />
                  <BadgePagamento status={os.status} titulos={os.financialEntries} />
                </td>
                <td className="td text-right">
                  {["ORCAMENTO", "CANCELADA"].includes(os.status) &&
                    os.invoices.every((n) => n.status === "CANCELADA") && (
                      <form action={deleteServiceOrder.bind(null, os.id)}>
                        <ConfirmButton
                          message={`Excluir a OS nº ${os.numero}? Não dá para desfazer.`}
                          className="text-xs font-medium text-red-600 hover:underline"
                        >
                          Excluir
                        </ConfirmButton>
                      </form>
                    )}
                </td>
              </LinhaLink>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
