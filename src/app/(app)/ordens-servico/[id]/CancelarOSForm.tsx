"use client";

import { useState } from "react";
import { money } from "@/lib/format";
import { setOSStatus } from "../actions";

export function CancelarOSForm({ id, valorPago }: { id: string; valorPago: number }) {
  const [motivo, setMotivo] = useState("");
  const ok = motivo.trim().length >= 5;

  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-red-600">
        Cancelar esta OS
      </summary>
      <form
        action={setOSStatus.bind(null, id, "CANCELADA")}
        className="mt-2 space-y-2"
      >
        <textarea
          name="motivo"
          rows={2}
          minLength={5}
          required
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Motivo do cancelamento (obrigatório, mín. 5 caracteres)"
          className="input"
        />
        <p className="text-xs text-muted">
          Peças já baixadas voltam ao estoque. O motivo fica registrado na OS,
          mesmo cancelando como administrador.
        </p>
        {valorPago > 0.001 && (
          <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            Esta OS já foi paga. Ao cancelar, os <b>{money(valorPago)}</b> recebidos
            saem do caixa do sistema: devolva o dinheiro ao cliente.
          </p>
        )}
        <button type="submit" disabled={!ok} className="btn-danger disabled:opacity-50">
          Confirmar cancelamento
        </button>
      </form>
    </details>
  );
}
