"use client";

import { useState } from "react";
import { BuscaItem } from "@/components/BuscaItem";

export interface ClienteBusca {
  id: string;
  nome: string;
  nomeFantasia?: string | null;
  cpfCnpj?: string | null;
  celular?: string | null;
  telefone?: string | null;
}

/**
 * Escolha do cliente digitando (nome, CPF/CNPJ ou telefone), no lugar da
 * lista de seleção. Guarda o id num campo escondido `name`.
 */
export function EscolherCliente({
  clientes,
  name = "partnerId",
  inicial = null,
  vazio = "Nenhum cliente escolhido",
}: {
  clientes: ClienteBusca[];
  name?: string;
  inicial?: string | null;
  vazio?: string;
}) {
  const [id, setId] = useState<string | null>(inicial);
  const escolhido = clientes.find((c) => c.id === id) ?? null;
  const fone = (c: ClienteBusca) => c.celular || c.telefone || null;

  return (
    <div>
      <input type="hidden" name={name} value={id ?? ""} />
      {escolhido ? (
        <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
          <span className="min-w-0">
            <span className="block truncate font-medium">{escolhido.nome}</span>
            <span className="block text-xs text-muted">
              {[escolhido.cpfCnpj, fone(escolhido)].filter(Boolean).join(" · ") || "—"}
            </span>
          </span>
          <button type="button" onClick={() => setId(null)} className="text-xs text-primary">
            trocar
          </button>
        </div>
      ) : (
        <>
          <BuscaItem
            itens={clientes.map((c) => ({
              id: c.id,
              nome: c.nome,
              codigos: [c.cpfCnpj, c.cpfCnpj?.replace(/\D/g, "")],
              extras: [
                c.nomeFantasia,
                c.celular,
                c.telefone,
                c.celular?.replace(/\D/g, ""),
                c.telefone?.replace(/\D/g, ""),
              ],
              detalhe: [c.cpfCnpj, fone(c)].filter(Boolean).join(" · ") || undefined,
            }))}
            onEscolher={setId}
            placeholder="Digite o nome, CPF ou telefone do cliente…"
          />
          <p className="mt-1 text-xs text-muted">{vazio}</p>
        </>
      )}
    </div>
  );
}
