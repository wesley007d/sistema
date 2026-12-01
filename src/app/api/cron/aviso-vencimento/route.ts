import { segredoConfere } from "@/lib/segredo";
import { enviarAvisosVencimento } from "@/lib/aviso-vencimento";
import { enviarRelatoriosMensais } from "@/lib/relatorio-mensal";

export const dynamic = "force-dynamic";

/**
 * Disparado por um cron externo (ex.: cron-job.org ou GitHub Actions
 * agendado) uma vez por dia — esta hospedagem não tem cron nativo. Protegido
 * por CRON_SECRET (query "?secret=" ou header "Authorization: Bearer ...").
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const secretEsperado = process.env.CRON_SECRET;
  const secretRecebido =
    url.searchParams.get("secret") ??
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  if (!segredoConfere(secretRecebido, secretEsperado)) {
    return new Response("não autorizado", { status: 401 });
  }

  // Avisos de vencimento e relatório mensal rodam separados: a falha de um
  // não impede o outro.
  const [avisos, relatorios] = await Promise.allSettled([
    enviarAvisosVencimento(),
    enviarRelatoriosMensais(),
  ]);
  const msg = (x: PromiseSettledResult<unknown>) =>
    x.status === "rejected"
      ? x.reason instanceof Error
        ? x.reason.message
        : String(x.reason)
      : undefined;
  const resultados = avisos.status === "fulfilled" ? avisos.value : [];
  const relatoriosMensais = relatorios.status === "fulfilled" ? relatorios.value : [];
  const ok = avisos.status === "fulfilled" && relatorios.status === "fulfilled";
  return Response.json(
    {
      ok,
      enviados: resultados.length,
      resultados,
      relatoriosMensais,
      erroAvisos: msg(avisos),
      erroRelatorios: msg(relatorios),
    },
    { status: ok ? 200 : 500 },
  );
}
