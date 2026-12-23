import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { ConfirmButton } from "@/components/ConfirmButton";
import { requireDbAdmin } from "@/lib/auth";
import { FUNCOES, FUNCAO_LABEL } from "@/lib/comissao";
import { atualizarColaborador, criarColaborador, excluirColaborador } from "./actions";

export const dynamic = "force-dynamic";

function Campos({
  c,
  usuarios,
}: {
  c?: {
    codigo: number;
    nome: string;
    funcao: string;
    comissaoPecas: number;
    comissaoServicos: number;
    userId: string | null;
  };
  usuarios: { id: string; nome: string }[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <div>
        <label className="label">Código</label>
        <input name="codigo" type="number" min={1} step={1} required defaultValue={c?.codigo} className="input" />
      </div>
      <div className="lg:col-span-2">
        <label className="label">Nome</label>
        <input name="nome" required defaultValue={c?.nome} className="input" />
      </div>
      <div>
        <label className="label">Função</label>
        <select name="funcao" defaultValue={c?.funcao ?? "VENDEDOR"} className="input">
          {FUNCOES.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">% sobre peças (vendedor)</label>
        <input name="comissaoPecas" inputMode="decimal" defaultValue={c ? String(c.comissaoPecas).replace(".", ",") : "0"} className="input" />
      </div>
      <div>
        <label className="label">% sobre mão de obra (mecânico)</label>
        <input name="comissaoServicos" inputMode="decimal" defaultValue={c ? String(c.comissaoServicos).replace(".", ",") : "0"} className="input" />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Login do sistema (opcional)</label>
        <select name="userId" defaultValue={c?.userId ?? ""} className="input">
          <option value="">— nenhum —</option>
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nome}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted">
          Quando essa pessoa entra no sistema, o PDV já vem com ela como vendedor.
        </p>
      </div>
    </div>
  );
}

export default async function VendedoresPage() {
  const { db } = await requireDbAdmin();
  const [colabs, usuarios] = await Promise.all([
    db.colaborador.findMany({ orderBy: [{ ativo: "desc" }, { codigo: "asc" }] }),
    db.user.findMany({ where: { ativo: true }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
  ]);
  const proximo = colabs.reduce((m, c) => Math.max(m, c.codigo), 0) + 1;

  return (
    <div>
      <PageHeader
        title="Vendedores e mecânicos"
        subtitle="Cadastre cada pessoa com um código e o % de comissão. No fim do mês, veja quanto pagar em Relatórios → Comissões."
      />
      <p className="mb-6 flex flex-wrap gap-4 text-sm">
        <Link href="/configuracoes" className="text-primary">
          ← voltar para Configurações
        </Link>
        <Link href="/relatorios/comissoes" className="text-primary">
          Ver relatório de comissões →
        </Link>
      </p>

      <section className="card mb-8 p-5">
        <h2 className="mb-4 font-semibold">Novo cadastro</h2>
        <form action={criarColaborador} className="space-y-4">
          <Campos
            c={{ codigo: proximo, nome: "", funcao: "VENDEDOR", comissaoPecas: 0, comissaoServicos: 0, userId: null }}
            usuarios={usuarios}
          />
          <SubmitButton>Cadastrar</SubmitButton>
        </form>
        <p className="mt-3 text-xs text-muted">
          Vendedor ganha o % sobre as <strong>peças</strong> das vendas em que for escolhido no PDV.
          Mecânico ganha o % sobre a <strong>mão de obra</strong> que fizer (linha de serviço do PDV e OS).
          Quem faz os dois: escolha &quot;Vendedor e mecânico&quot; e preencha os dois %.
        </p>
      </section>

      {colabs.length === 0 ? (
        <p className="text-sm text-muted">Ninguém cadastrado ainda.</p>
      ) : (
        <div className="space-y-4">
          {colabs.map((c) => (
            <section key={c.id} className={`card p-5 ${c.ativo ? "" : "opacity-70"}`}>
              <h3 className="mb-3 font-semibold">
                <span className="font-mono text-muted">#{c.codigo}</span> {c.nome}{" "}
                <span className="badge bg-blue-100 text-blue-700">{FUNCAO_LABEL[c.funcao] ?? c.funcao}</span>{" "}
                {!c.ativo && <span className="badge bg-red-100 text-red-700">inativo</span>}
              </h3>
              <form action={atualizarColaborador.bind(null, c.id)} className="space-y-3 border-t border-border pt-3">
                <Campos c={c} usuarios={usuarios} />
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="ativo" defaultChecked={c.ativo} className="size-4" />
                    Ativo (aparece no PDV e na OS)
                  </label>
                  <SubmitButton className="btn-ghost">Salvar alterações</SubmitButton>
                </div>
              </form>
              <form action={excluirColaborador.bind(null, c.id)} className="mt-3 border-t border-border pt-3">
                <ConfirmButton message={`Excluir ${c.nome}? Se já tiver vendas, ele só fica inativo (o histórico continua no relatório).`}>
                  Excluir
                </ConfirmButton>
              </form>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
