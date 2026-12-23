"use client";

import { useState } from "react";

export interface ColaboradorOpcao {
  id: string;
  codigo: number;
  nome: string;
  funcao: string;
}

/**
 * Escolha de vendedor/mecânico pelo CÓDIGO (digita o número e o nome aparece)
 * ou pela lista. Controlado (`value`/`onChange`) ou solto com `name` (form).
 */
export function EscolherColaborador({
  opcoes,
  value,
  defaultValue = "",
  onChange,
  name,
  vazio = "— sem vendedor —",
  compacto = false,
}: {
  opcoes: ColaboradorOpcao[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string, nome: string | null) => void;
  /** com `name`, grava o id escolhido num campo escondido do formulário */
  name?: string;
  vazio?: string;
  compacto?: boolean;
}) {
  const [interno, setInterno] = useState(defaultValue);
  const atual = value ?? interno;
  const escolhido = opcoes.find((o) => o.id === atual) ?? null;
  const [codigo, setCodigo] = useState(escolhido ? String(escolhido.codigo) : "");
  const [naoAchou, setNaoAchou] = useState(false);

  function escolher(id: string) {
    const o = opcoes.find((x) => x.id === id) ?? null;
    setInterno(id);
    setCodigo(o ? String(o.codigo) : "");
    setNaoAchou(false);
    onChange?.(id, o?.nome ?? null);
  }

  function digitarCodigo(txt: string) {
    const so = txt.replace(/\D/g, "");
    setCodigo(so);
    if (!so) {
      setNaoAchou(false);
      setInterno("");
      onChange?.("", null);
      return;
    }
    const o = opcoes.find((x) => String(x.codigo) === so);
    setNaoAchou(!o);
    setInterno(o?.id ?? "");
    onChange?.(o?.id ?? "", o?.nome ?? null);
  }

  const tam = compacto ? "py-1 text-xs" : "";
  return (
    <div>
      {name && <input type="hidden" name={name} value={atual} />}
      <div className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          placeholder="Cód."
          title="Digite o código"
          className={`input w-16 shrink-0 text-center font-mono ${tam}`}
          value={codigo}
          onChange={(e) => digitarCodigo(e.target.value)}
          onKeyDown={(e) => {
            // Enter no código não envia a venda
            if (e.key === "Enter") e.preventDefault();
          }}
        />
        <select
          className={`input min-w-0 flex-1 ${tam}`}
          value={atual}
          onChange={(e) => escolher(e.target.value)}
        >
          <option value="">{vazio}</option>
          {opcoes.map((o) => (
            <option key={o.id} value={o.id}>
              {o.codigo} — {o.nome}
            </option>
          ))}
        </select>
      </div>
      {naoAchou && (
        <p className="mt-1 text-xs text-red-600">Código {codigo} não cadastrado.</p>
      )}
    </div>
  );
}
