import { linkWhatsapp, numeroWhatsapp } from "@/lib/whatsapp-orcamento";
import { EnviarImagemWhatsapp } from "@/components/EnviarImagemWhatsapp";

type Props = {
  vendaId: string;
  numero: number;
  clienteNome?: string | null;
  telefones: (string | null | undefined)[];
  className?: string;
};

/**
 * Manda o orçamento pelo WhatsApp como FOTO do cupom (igual à impressão).
 * Celular/Windows: abre o Compartilhar com a foto; senão copia a foto e abre a
 * conversa do cliente (Ctrl+V).
 */
export function BotaoWhatsappOrcamento({
  vendaId,
  numero,
  clienteNome,
  telefones,
  className,
}: Props) {
  const nome = clienteNome?.trim();
  const primeiroNome =
    nome && nome.toLowerCase() !== "consumidor" ? nome.split(/\s+/)[0] : null;
  const texto = `${primeiroNome ? `Olá, ${primeiroNome}! ` : ""}Segue o seu orçamento nº ${numero}.`;
  return (
    <EnviarImagemWhatsapp
      cupomVendaId={vendaId}
      nomeArquivo={`Orcamento-${numero}.png`}
      linkConversa={linkWhatsapp(texto, numeroWhatsapp(...telefones))}
      className={className ?? "btn-ghost"}
    />
  );
}
