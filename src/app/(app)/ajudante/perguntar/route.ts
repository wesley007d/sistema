import { getCurrentUser, getEmpresaLayout, isOwner } from "@/lib/auth";
import { responder } from "@/lib/ajudante";
import { situacaoAssinatura } from "@/lib/assinatura";
import { scopedDb } from "@/lib/tenant-db";

/** Ajudante: recebe { pergunta } e devolve a resposta pronta. Só leitura. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.senhaProvisoria)
    return Response.json({ erro: "Entre no sistema de novo." }, { status: 401 });
  // mesmo bloqueio do layout, que não roda para rotas
  const empresa = await getEmpresaLayout();
  const assinatura = situacaoAssinatura({
    assinaturaStatus: empresa?.assinaturaStatus,
    assinaturaVence: empresa?.assinaturaVence,
  });
  if (!isOwner(user) && assinatura.bloqueada)
    return Response.json({ erro: "Assinatura vencida." }, { status: 403 });

  const corpo = (await req.json().catch(() => null)) as { pergunta?: unknown } | null;
  const pergunta =
    typeof corpo?.pergunta === "string" ? corpo.pergunta.trim().slice(0, 200) : "";
  if (!pergunta) return Response.json({ erro: "Escreva uma pergunta." }, { status: 400 });

  return Response.json(await responder(scopedDb(user.companyId), user, pergunta));
}
