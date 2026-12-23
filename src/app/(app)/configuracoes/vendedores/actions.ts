"use server";

import { revalidatePath } from "next/cache";
import { bool, optStr, parseNumber, str } from "@/lib/format";
import { requireDbAdmin } from "@/lib/auth";
import { FUNCOES } from "@/lib/comissao";
import type { ScopedDb } from "@/lib/tenant-db";

const CAMINHO = "/configuracoes/vendedores";

async function lerDados(db: ScopedDb, formData: FormData, id: string | null) {
  const nome = str(formData.get("nome"));
  if (!nome) throw new Error("Informe o nome.");
  const codigo = Math.trunc(parseNumber(formData.get("codigo")));
  if (!Number.isFinite(codigo) || codigo <= 0 || codigo > 999999)
    throw new Error("O código precisa ser um número maior que zero.");
  const repetido = await db.colaborador.findFirst({
    where: { codigo, ...(id ? { NOT: { id } } : {}) },
    select: { nome: true },
  });
  if (repetido) throw new Error(`O código ${codigo} já é de ${repetido.nome}. Use outro.`);

  const f = str(formData.get("funcao"));
  const funcao = FUNCOES.some((x) => x.key === f) ? f : "VENDEDOR";
  const pct = (campo: string) => {
    const v = parseNumber(formData.get(campo));
    if (v < 0 || v > 100) throw new Error("A comissão deve ficar entre 0% e 100%.");
    return Math.round(v * 100) / 100;
  };
  const userId = optStr(formData.get("userId"));
  if (userId) {
    const u = await db.user.findFirst({ where: { id: userId }, select: { id: true } });
    if (!u) throw new Error("Usuário do sistema não encontrado.");
  }
  return {
    nome,
    codigo,
    funcao,
    comissaoPecas: funcao === "MECANICO" ? 0 : pct("comissaoPecas"),
    comissaoServicos: funcao === "VENDEDOR" ? 0 : pct("comissaoServicos"),
    userId,
  };
}

export async function criarColaborador(formData: FormData) {
  const { user, db } = await requireDbAdmin();
  const dados = await lerDados(db, formData, null);
  await db.colaborador.create({ data: { ...dados, companyId: user.companyId } });
  revalidatePath(CAMINHO);
}

export async function atualizarColaborador(id: string, formData: FormData) {
  const { db } = await requireDbAdmin();
  const dados = await lerDados(db, formData, id);
  await db.colaborador.update({
    where: { id },
    data: { ...dados, ativo: bool(formData.get("ativo")) },
  });
  revalidatePath(CAMINHO);
}

/** Exclui só quem nunca foi usado; com histórico, apenas inativa (não perde o relatório). */
export async function excluirColaborador(id: string) {
  const { db } = await requireDbAdmin();
  const c = await db.colaborador.findUniqueOrThrow({
    where: { id },
    select: { _count: { select: { vendas: true, itensMao: true, ordens: true } } },
  });
  const usado = c._count.vendas + c._count.itensMao + c._count.ordens > 0;
  if (usado) await db.colaborador.update({ where: { id }, data: { ativo: false } });
  else await db.colaborador.delete({ where: { id } });
  revalidatePath(CAMINHO);
}
