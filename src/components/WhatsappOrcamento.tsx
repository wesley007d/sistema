import { linkWhatsapp, mensagemWhatsapp, numeroWhatsapp } from "@/lib/whatsapp-orcamento";
import { EnviarImagemWhatsapp } from "@/components/EnviarImagemWhatsapp";

type Props = {
  vendaId: string;
  numero: number;
  clienteNome?: string | null;
  telefones: (string | null | undefined)[];
  className?: string;
  /** nome da loja na mensagem */
  loja?: string | null;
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
  loja,
}: Props) {
  const texto = mensagemWhatsapp({ cliente: clienteNome, numero, loja });
  return (
    <EnviarImagemWhatsapp
      cupomVendaId={vendaId}
      nomeArquivo={`Orcamento-${numero}.png`}
      linkConversa={linkWhatsapp(texto, numeroWhatsapp(...telefones))}
      className={className ?? "btn-ghost"}
    />
  );
}
