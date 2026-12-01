import {
  linkWhatsapp,
  mensagemOrcamento,
  numeroWhatsapp,
} from "@/lib/whatsapp-orcamento";

type Props = {
  orcamento: Parameters<typeof mensagemOrcamento>[0];
  telefones: (string | null | undefined)[];
  className?: string;
};

/** Abre o WhatsApp com o orçamento escrito; sem telefone, escolhe o contato lá. */
export function BotaoWhatsappOrcamento({ orcamento, telefones, className }: Props) {
  const numero = numeroWhatsapp(...telefones);
  return (
    <a
      href={linkWhatsapp(mensagemOrcamento(orcamento), numero)}
      target="_blank"
      rel="noopener noreferrer"
      className={className ?? "btn-ghost"}
      title={
        numero
          ? "Enviar o orçamento pelo WhatsApp do cliente"
          : "Cliente sem celular no cadastro: escolha o contato no WhatsApp"
      }
    >
      WhatsApp
    </a>
  );
}
