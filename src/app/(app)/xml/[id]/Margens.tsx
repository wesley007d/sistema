"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { BuscaItem, type ItemBusca } from "@/components/BuscaItem";
import { money, num } from "@/lib/format";
import { vendaPorMargem } from "@/lib/preco";
import { FORM_CRIAR_TODOS, FORM_LANCAR } from "./form-lancar";

export interface ProdutoOpcao {
  id: string;
  sku: string;
  nome: string;
  marca: string | null;
  codigoBarras: string | null;
  precoVenda: number;
  estoque: number;
}

const Ctx = createContext<{
  geral: string;
  setGeral: (v: string) => void;
  marcas: Record<string, string>;
  setMarca: (itemId: string, v: string) => void;
  produtos: ItemBusca[];
}>({ geral: "", setGeral: () => {}, marcas: {}, setMarca: () => {}, produtos: [] });

/** Enter vai para o campo de baixo em vez de enviar o formulário */
function enterDesce(e: KeyboardEvent<HTMLInputElement>, seletor: string) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const campos = [...document.querySelectorAll<HTMLInputElement>(seletor)];
  campos[campos.indexOf(e.currentTarget) + 1]?.focus();
}

/** Valores digitados que a tabela de itens divide com os formulários da página. */
export function MargensProvider({
  produtos,
  children,
}: {
  produtos: ProdutoOpcao[];
  children: ReactNode;
}) {
  const itens = useMemo(
    () =>
      produtos.map((p) => ({
        id: p.id,
        nome: p.nome,
        codigos: [p.sku, p.codigoBarras],
        extras: [p.marca],
        detalhe: (
          <>
            <b className="text-foreground">{p.marca || "sem marca"}</b> · {p.sku} · estoque{" "}
            {num(p.estoque)}
          </>
        ),
        direita: money(p.precoVenda),
      })),
    [produtos],
  );
  const [geral, setGeral] = useState("40");
  const [marcas, setMarcas] = useState<Record<string, string>>({});
  const setMarca = (itemId: string, v: string) =>
    setMarcas((m) => ({ ...m, [itemId]: v }));
  return (
    <Ctx.Provider value={{ geral, setGeral, marcas, setMarca, produtos: itens }}>
      {children}
    </Ctx.Provider>
  );
}

export function MargemGeral() {
  const { geral, setGeral } = useContext(Ctx);
  return (
    <input
      type="number"
      name="margem"
      min={0}
      max={99.99}
      step="0.01"
      value={geral}
      onChange={(e) => setGeral(e.target.value)}
      className="input max-w-28"
    />
  );
}

/** Colunas Margem e Venda do item: em branco vale a geral; mostra o preço que vai ficar. */
export function MargemItem({
  itemId,
  descricao,
  custo,
  vendaAtual,
}: {
  itemId: string;
  descricao: string;
  custo: number;
  /** preço de venda atual do produto vinculado */
  vendaAtual: number | null;
}) {
  const { geral } = useContext(Ctx);
  const [propria, setPropria] = useState("");
  const usada = propria.trim() || geral.trim();
  const pct = Number(usada);
  const venda =
    usada && custo > 0 && pct >= 0 && pct < 100 ? vendaPorMargem(custo, pct) : null;
  // lucro por unidade com o preço que vai valer (o novo ou o que o produto mantém)
  const precoFinal = venda ?? vendaAtual;
  const passou = usada !== "" && pct >= 100;
  const lucro = precoFinal != null && custo > 0 ? precoFinal - custo : null;

  return (
    <>
      <td className="td">
        <input
          type="number"
          name={`margem_${itemId}`}
          form={FORM_LANCAR}
          min={0}
          max={99.99}
          step="0.01"
          value={propria}
          placeholder={geral || "—"}
          aria-label={`Margem de ${descricao}`}
          data-margem-item
          onChange={(e) => setPropria(e.target.value)}
          onKeyDown={(e) => enterDesce(e, "[data-margem-item]")}
          className="input input-num mt-5 py-1 text-right"
        />
        {/* o mt-5 de cima compensa esta linha: o campo segue no meio da linha */}
        <span
          className={`block h-5 whitespace-nowrap pt-1 text-right text-[11px] font-semibold uppercase tabular-nums ${
            passou || (lucro != null && lucro < 0.005) ? "text-red-600" : "text-green-700"
          }`}
        >
          {passou
            ? "Máximo 99,99%"
            : lucro != null &&
              `${lucro <= -0.005 ? "Prejuízo" : "Lucro"} ${money(Math.abs(lucro))}`}
        </span>
      </td>
      <td className="td whitespace-nowrap text-right tabular-nums">
        {venda != null ? (
          <span className="font-bold">{money(venda)}</span>
        ) : (
          <span className="text-xs uppercase text-muted">
            {vendaAtual != null ? (
              <>
                <span className="block">mantém</span>
                {money(vendaAtual)}
              </>
            ) : (
              "não muda"
            )}
          </span>
        )}
      </td>
    </>
  );
}

/**
 * Marca de um item cujo produto ainda não tem marca. Sem produto, é gravada ao
 * criar/vincular; com produto, ao lançar a nota.
 */
export function MarcaItem({
  itemId,
  descricao,
  vinculado,
}: {
  itemId: string;
  descricao: string;
  vinculado: boolean;
}) {
  const { marcas, setMarca } = useContext(Ctx);
  return (
    <input
      name={`marca_${itemId}`}
      form={vinculado ? FORM_LANCAR : FORM_CRIAR_TODOS}
      list="marcas-xml"
      maxLength={100}
      autoComplete="off"
      value={marcas[itemId] ?? ""}
      placeholder="marca…"
      aria-label={`Marca de ${descricao}`}
      data-marca-item
      onChange={(e) => setMarca(itemId, e.target.value)}
      onKeyDown={(e) => enterDesce(e, "[data-marca-item]")}
      className="input py-1"
    />
  );
}

/**
 * Liga o item a um produto: procura digitando nome, código ou marca, ou marca
 * "criar novo". Leva junto a marca digitada na linha.
 */
export function VincularProduto({
  itemId,
  action,
}: {
  itemId: string;
  action: (formData: FormData) => Promise<void>;
}) {
  const { marcas, produtos } = useContext(Ctx);
  const [id, setId] = useState("");
  const [novo, setNovo] = useState(false);
  const escolhido = produtos.find((p) => p.id === id);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="marca" value={marcas[itemId] ?? ""} />
      <input type="hidden" name="productId" value={id} />
      <input type="hidden" name="criarNovo" value={novo ? "1" : ""} />
      {escolhido ? (
        <div className="rounded-md border border-border px-2 py-1 text-xs">
          <span className="block font-medium">{escolhido.nome}</span>
          <span className="block text-muted">{escolhido.detalhe}</span>
          <button type="button" className="text-primary" onClick={() => setId("")}>
            trocar
          </button>
        </div>
      ) : (
        <BuscaItem
          itens={produtos}
          flutuante
          placeholder="Nome, código ou marca…"
          onEscolher={(v) => {
            setId(v);
            setNovo(false);
          }}
        />
      )}
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={novo}
            onChange={(e) => {
              setNovo(e.target.checked);
              if (e.target.checked) setId("");
            }}
          />
          criar novo
        </label>
        <button
          type="submit"
          className="btn-ghost px-2 py-1 text-xs"
          disabled={!id && !novo}
        >
          {novo ? "criar e vincular" : "vincular"}
        </button>
      </div>
    </form>
  );
}

/** Barra presa no rodapé da tela: lança a nota sem precisar subir a página. */
export function BarraLancar({
  vinculados,
  naoVinculados,
}: {
  vinculados: number;
  naoVinculados: number;
}) {
  const [enviando, setEnviando] = useState(false);
  return (
    <div className="card sticky bottom-3 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 p-4 shadow-lg">
      <p className="text-sm">
        <b>{vinculados}</b> item(ns) pronto(s) para lançar.
        {naoVinculados > 0 && (
          <span className="block text-amber-700">
            {naoVinculados} item(ns) ainda sem produto vinculado NÃO entram no estoque.
          </span>
        )}
      </p>
      <button
        type="submit"
        form={FORM_LANCAR}
        className="btn-primary"
        disabled={enviando || vinculados === 0}
        onClick={(e) => {
          // trava o segundo clique, depois que este já enviou o formulário
          if (e.currentTarget.form?.checkValidity()) setTimeout(() => setEnviando(true), 0);
        }}
      >
        {enviando ? "Aguarde…" : "Lançar em estoque"}
      </button>
    </div>
  );
}
