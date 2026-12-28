import { can, requireDb } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { CatalogoTabs } from "@/components/CatalogoTabs";
import { ProductForm } from "../ProductForm";
import { createProduct } from "../actions";
import { nomesFornecedores } from "@/lib/compras-produto";

export const dynamic = "force-dynamic";

export default async function NovoProdutoPage() {
  const { user, db } = await requireDb();
  const [categorias, fornecedores] = await Promise.all([
    db.category.findMany({ orderBy: { nome: "asc" } }),
    nomesFornecedores(db),
  ]);
  return (
    <div>
      <CatalogoTabs canServicos={can(user, "servicos")} />
      <PageHeader
        title="Novo produto"
        subtitle="Cadastro de peça — para mão de obra, use a aba Serviços"
      />
      <ProductForm
        action={createProduct}
        categorias={categorias.map((c) => c.nome)}
        isAdmin={user.role === "ADMIN"}
        fornecedores={fornecedores}
      />
    </div>
  );
}
