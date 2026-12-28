import { Field } from "@/components/Field";

/** Fornecedor da compra: digita livre ou escolhe um já conhecido. */
export function CampoFornecedor({ nomes }: { nomes: string[] }) {
  return (
    <Field label="Fornecedor" name="fornecedor" hint="De quem comprou (só para entrada)">
      <input
        id="fornecedor"
        name="fornecedor"
        list="lista-fornecedores"
        maxLength={120}
        autoComplete="off"
        className="input"
      />
      <datalist id="lista-fornecedores">
        {nomes.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </Field>
  );
}
