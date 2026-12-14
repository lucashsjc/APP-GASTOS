import { useMemo, useState } from 'react'
import { aplicarPlanoRecorrencia, moverOcorrencia } from '../data/acoes'
import { repo } from '../data/repo'
import type { Aba, Carteira, Forma, Gasto, NovoGasto, Recorrencia } from '../data/types'
import { useEstado } from '../estado'
import {
  type Certo,
  CARTEIRAS,
  carteiraDe,
  descricoesMaisUsadas,
  gastosRepetidos,
  observacoesMaisUsadas,
  dividirParcelas,
  gerarParcelas,
  lembrarPorDescricao,
  planejarEdicaoRecorrencia,
} from '../lib/calculos'
import { cajuAtivo } from '../lib/caju'
import { CATEGORIAS, sugerirCategoria } from '../lib/categorias'
import { dataCurta, dataNoMes, diaDe, horaSP, mesDe, nomeDoMes, somarMeses, tituloDoMes } from '../lib/datas'
import { formatarReais, lerReais } from '../lib/dinheiro'
import { Folha } from './Folha'
import { IconeCalendario, IconeCarteira, IconeCategoria, IconeCheck } from './icones'

export type ModoGasto =
  /** `sugestao`: valor e parcelas do "Posso comprar?", ou o nome de uma compra futura. */
  | { aba: Aba; origem: 'topo' | 'certos'; sugestao?: Sugestao }
  | { aba: Aba; gasto: Gasto }
  /** `ocorrencia`: a do mês aberto, para mudar a data só nele. */
  | { aba: Aba; recorrencia: Recorrencia; ocorrencia?: Certo }

export interface Sugestao {
  valor_centavos: number
  parcelas: number
  descricao?: string
}

type Tipo = 'uma' | 'parcelado' | 'todo_mes'

const TIPOS: { id: Tipo; rotulo: string }[] = [
  { id: 'uma', rotulo: 'Uma vez' },
  { id: 'parcelado', rotulo: 'Parcelado' },
  { id: 'todo_mes', rotulo: 'Todo mês' },
]

function reaisDigitados(centavos: number): string {
  return formatarReais(centavos).replace('R$ ', '')
}

export function FolhaGasto({ modo, aoFechar, aoSalvar }: { modo: ModoGasto; aoFechar: () => void; aoSalvar?: () => void }) {
  const { dados, hoje, mes, executar, avisar } = useEstado()
  const aba = modo.aba
  const mesAtual = mesDe(hoje)

  const gastoEditado = 'gasto' in modo ? modo.gasto : null
  const recEditada = 'recorrencia' in modo ? modo.recorrencia : null
  const ocorrencia = 'ocorrencia' in modo ? (modo.ocorrencia ?? null) : null

  // Parcelas da mesma compra. Só dá para mudar total e parcelas se a compra estiver completa
  // (na importação, às vezes só as parcelas futuras existem).
  const grupo = useMemo(
    () =>
      gastoEditado?.tipo === 'parcela' && gastoEditado.grupo_id
        ? dados.gastos
            .filter((g) => g.grupo_id === gastoEditado.grupo_id)
            .sort((a, b) => (a.parcela_numero ?? 0) - (b.parcela_numero ?? 0))
        : [],
    [dados.gastos, gastoEditado],
  )
  const grupoCompleto = grupo.length > 0 && grupo.length === grupo[0].parcela_total && grupo[0].parcela_numero === 1

  const inicial = (() => {
    if (recEditada) {
      return {
        tipo: 'todo_mes' as Tipo,
        valor: reaisDigitados(recEditada.valor_centavos),
        descricao: recEditada.descricao,
        data: dataNoMes(mes, recEditada.dia),
        categoria: recEditada.categoria,
        observacao: recEditada.observacao,
        separado: recEditada.separado,
        dinheiroAParte: recEditada.dinheiro_a_parte,
        forma: recEditada.forma ?? 'credito',
        certo: true,
        parcelas: 2,
      }
    }
    if (gastoEditado) {
      const comoGrupo = gastoEditado.tipo === 'parcela' && grupoCompleto
      return {
        tipo: (comoGrupo ? 'parcelado' : 'uma') as Tipo,
        valor: reaisDigitados(comoGrupo ? grupo.reduce((s, g) => s + g.valor_centavos, 0) : gastoEditado.valor_centavos),
        descricao: gastoEditado.descricao,
        data: comoGrupo ? grupo[0].data : gastoEditado.data,
        categoria: gastoEditado.categoria,
        observacao: gastoEditado.observacao,
        separado: gastoEditado.separado,
        dinheiroAParte: gastoEditado.dinheiro_a_parte,
        forma: gastoEditado.forma ?? 'credito',
        certo: gastoEditado.tipo !== 'unico',
        parcelas: gastoEditado.parcela_total ?? 2,
      }
    }
    const origem = 'origem' in modo ? modo.origem : 'topo'
    const sugestao = 'sugestao' in modo ? modo.sugestao : undefined
    return {
      tipo: (origem === 'certos' ? 'todo_mes' : sugestao && sugestao.parcelas > 1 ? 'parcelado' : 'uma') as Tipo,
      valor: sugestao ? reaisDigitados(sugestao.valor_centavos) : '',
      descricao: sugestao?.descricao ?? '',
      // Pelo + do topo, a data é hoje; pela lista de certos, um dia do mês que está aberto.
      data: origem === 'topo' || mes === mesAtual ? hoje : dataNoMes(mes, diaDe(hoje)),
      categoria: '',
      observacao: '',
      separado: false,
      dinheiroAParte: false,
      forma: 'credito' as Forma,
      certo: origem === 'certos',
      parcelas: sugestao && sugestao.parcelas > 1 ? sugestao.parcelas : 2,
    }
  })()

  const [tipo, setTipo] = useState<Tipo>(inicial.tipo)
  const [valorTexto, setValorTexto] = useState(inicial.valor)
  const [descricao, setDescricao] = useState(inicial.descricao)
  const [data, setData] = useState(inicial.data)
  // Horário da compra: o que já estava gravado ou, num gasto novo de hoje, a hora de agora.
  const [hora, setHora] = useState(
    gastoEditado ? (gastoEditado.hora ?? '') : !recEditada && inicial.data === hoje ? horaSP() : '',
  )
  const [dia, setDia] = useState(recEditada?.dia ?? diaDe(inicial.data))
  // Data da ocorrência do mês aberto (muda só nesse mês).
  const [dataNoMesAberto, setDataNoMesAberto] = useState(ocorrencia?.data ?? '')
  // Carteira do Caju: null = pela categoria (Transporte → mobilidade, o resto → refeição).
  const [carteira, setCarteira] = useState<Carteira | null>(gastoEditado?.carteira ?? null)
  const [categoria, setCategoria] = useState(inicial.categoria)
  const [categoriaEscolhida, setCategoriaEscolhida] = useState(Boolean(inicial.categoria))
  const [forma, setForma] = useState<Forma>(inicial.forma)
  const [formaEscolhida, setFormaEscolhida] = useState(Boolean(gastoEditado || recEditada))
  // "Uma vez" aberto pela página de fixos vira um previsto só deste mês.
  const [certo] = useState(inicial.certo)
  const [parcelas, setParcelas] = useState(inicial.parcelas)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  // Gasto novo pelo +: começa só com valor e nome; o resto fica em "Mais opções" (com os valores automáticos).
  const rapido = !gastoEditado && !recEditada && 'origem' in modo && modo.origem === 'topo' && !(modo.sugestao && modo.sugestao.parcelas > 1)
  const [completo, setCompleto] = useState(!rapido)

  const editando = Boolean(gastoEditado || recEditada)
  const valor = lerReais(valorTexto)
  const sugestoes = useMemo(() => descricoesMaisUsadas(dados, aba), [dados, aba])
  const sugestoesObs = useMemo(() => observacoesMaisUsadas(dados), [dados])
  const repetidos = useMemo(() => (rapido ? gastosRepetidos(dados, aba, hoje, 6) : []), [rapido, dados, aba, hoje])
  // Recentes: os nomes mais usados, com o valor de sempre quando ele se repete. Tocar preenche (não salva).
  const recentes = useMemo(() => {
    const lista: { descricao: string; valor_centavos: number | null }[] = repetidos.map((r) => ({
      descricao: r.descricao,
      valor_centavos: r.valor_centavos,
    }))
    for (const s of sugestoes) if (!lista.some((r) => r.descricao.toLowerCase() === s.toLowerCase())) lista.push({ descricao: s, valor_centavos: null })
    return lista.slice(0, 6)
  }, [repetidos, sugestoes])
  const [aberto, setAberto] = useState<'categoria' | 'mes' | null>(null)
  const categoriaFinal = categoria || (descricao.trim() ? sugerirCategoria(descricao) : 'Outros')
  const carteiraAtual = carteira ?? carteiraDe({ categoria: categoriaFinal })
  const escolherRecente = (r: { descricao: string; valor_centavos: number | null }) => {
    mudarDescricao(r.descricao)
    if (r.valor_centavos !== null) setValorTexto(reaisDigitados(r.valor_centavos))
  }

  const [observacao, setObservacao] = useState(inicial.observacao)
  const [separado, setSeparado] = useState(inicial.separado)
  const [dinheiroAParte, setDinheiroAParte] = useState(inicial.dinheiroAParte)
  const aPartirDe = mes > mesAtual ? mes : mesAtual
  // "Descontar no mês": no Caju (que chega no fim do mês e vale para o seguinte) e no Nubank (compra que
  // já entra na próxima fatura). Vazio = o mês da data.
  const [mesConta, setMesConta] = useState(gastoEditado?.mes_conta ?? '')
  const podeMudarMes = tipo === 'uma' && !recEditada && gastoEditado?.tipo !== 'parcela'
  const mesDaData = /^\d{4}-\d{2}-\d{2}$/.test(data) ? mesDe(data) : null
  const mesesConta = mesDaData ? [-1, 0, 1].map((n) => somarMeses(mesDaData, n)) : []
  // "Outro mês": qualquer mês de um ano antes até um ano depois da data da compra.
  const todosOsMeses = mesDaData ? Array.from({ length: 25 }, (_, i) => somarMeses(mesDaData, i - 12)) : []
  const mesFinal = podeMudarMes && mesConta && mesConta !== mesDaData ? mesConta : null

  /** Ao escrever a descrição, sugere a categoria e a forma usadas da última vez. */
  const mudarDescricao = (texto: string) => {
    setDescricao(texto)
    const lembrado = lembrarPorDescricao(dados, aba, texto)
    if (!categoriaEscolhida) setCategoria(lembrado.categoria ?? (texto.trim() ? sugerirCategoria(texto) : ''))
    if (!formaEscolhida && lembrado.forma) setForma(lembrado.forma)
  }

  const textoParcelas = (() => {
    if (tipo !== 'parcelado' || !valor || parcelas < 2) return null
    const valores = dividirParcelas(valor, parcelas)
    if (valores[0] === valores[1]) return `${parcelas}x de ${formatarReais(valores[1])}`
    return `${parcelas}x de ${formatarReais(valores[1])} (a 1ª de ${formatarReais(valores[0])})`
  })()

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!valor || valor <= 0) return setErro('Digite um valor maior que zero.')
    if (!descricao.trim()) return setErro('Escreva uma descrição.')
    if (tipo === 'parcelado' && (parcelas < 2 || parcelas > 48)) return setErro('Parcelas: de 2 a 48.')
    if (tipo === 'parcelado' && valor < parcelas) return setErro('O total é menor que um centavo por parcela.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return setErro('Escolha a data.')
    if (aba === 'caju' && !recEditada && !cajuAtivo(mesFinal ?? mesDe(data))) {
      return setErro('O Caju acabou em janeiro de 2027. Registre este gasto no Nubank.')
    }
    setErro(null)

    const comum = {
      aba,
      forma: aba === 'nubank' ? forma : null,
      descricao: descricao.trim(),
      categoria: categoria || sugerirCategoria(descricao),
    }
    const extras = { observacao: observacao.trim(), separado, dinheiro_a_parte: aba === 'nubank' && dinheiroAParte }
    const horaFinal = tipo === 'uma' && /^\d{2}:\d{2}$/.test(hora) ? hora : null
    const carteiraFinal = aba === 'caju' ? carteira : null
    const unico = (tipoGasto: NovoGasto['tipo']): NovoGasto => ({
      ...comum,
      ...extras,
      mes_conta: mesFinal,
      hora: horaFinal,
      carteira: carteiraFinal,
      valor_centavos: valor,
      data,
      tipo: tipoGasto,
      recorrencia_id: null,
      grupo_id: null,
      parcela_numero: null,
      parcela_total: null,
      caiu_manual: null,
    })

    setSalvando(true)
    const ok = await executar(async () => {
      if (recEditada) {
        const alteracoes = { ...comum, ...extras, valor_centavos: valor, dia }
        const mudouOFixo = (Object.keys(alteracoes) as (keyof typeof alteracoes)[]).some(
          (k) => alteracoes[k] !== recEditada[k],
        )
        if (mudouOFixo) {
          await aplicarPlanoRecorrencia(recEditada, planejarEdicaoRecorrencia(dados, recEditada, alteracoes, aPartirDe))
        }
        const mudouAData = ocorrencia && /^\d{4}-\d{2}-\d{2}$/.test(dataNoMesAberto) && dataNoMesAberto !== ocorrencia.data
        if (ocorrencia && mudouAData) {
          // Se o fixo mudou, o ajuste antigo deste mês foi apagado: grava um novo com os valores novos.
          const atual: Certo = mudouOFixo ? { ...ocorrencia, gasto: null, ...comum, valor_centavos: valor } : ocorrencia
          await moverOcorrencia(atual, dataNoMesAberto)
        }
      } else if (gastoEditado && tipo === 'parcelado') {
        // Refaz a compra inteira com o novo total e número de parcelas.
        // Mantém o "pago" de cada parcela que continua existindo.
        const pagas = new Set(grupo.filter((g) => g.pago).map((g) => g.parcela_numero))
        await repo.excluirGastos(grupo.map((g) => g.id))
        await repo.criarGastos(
          gerarParcelas({ ...comum, total_centavos: valor, data, parcelas }, gastoEditado.grupo_id ?? crypto.randomUUID()).map(
            (p) => ({ ...p, ...extras, carteira: carteiraFinal, pago: pagas.has(p.parcela_numero) }),
          ),
        )
      } else if (gastoEditado) {
        const tipoGasto = gastoEditado.tipo === 'parcela' ? 'parcela' : certo ? 'certo_unico' : 'unico'
        await repo.atualizarGasto(gastoEditado.id, {
          ...comum,
          ...extras,
          valor_centavos: valor,
          data,
          tipo: tipoGasto,
          carteira: carteiraFinal,
          ...(tipoGasto === 'parcela' ? {} : { mes_conta: mesFinal, hora: horaFinal }),
        })
      } else if (tipo === 'uma') {
        await repo.criarGastos([unico(certo ? 'certo_unico' : 'unico')])
      } else if (tipo === 'parcelado') {
        await repo.criarGastos(
          gerarParcelas({ ...comum, total_centavos: valor, data, parcelas }, crypto.randomUUID()).map((p) => ({
            ...p,
            ...extras,
            carteira: carteiraFinal,
          })),
        )
      } else {
        await repo.criarRecorrencia({
          ...comum,
          ...extras,
          valor_centavos: valor,
          dia: diaDe(data),
          inicio: mesDe(data),
          fim: null,
        })
      }
    })
    setSalvando(false)
    if (!ok) return
    if (aba === 'nubank' && dinheiroAParte !== inicial.dinheiroAParte) {
      avisar(dinheiroAParte ? 'Pago com dinheiro à parte: fora do livre para gastar.' : 'Voltou a contar no livre para gastar.')
    } else if (tipo === 'uma' && (mesFinal ?? mesDe(data)) !== mes && (!editando || mesFinal !== (gastoEditado?.mes_conta ?? null))) {
      avisar(`Gasto salvo em ${nomeDoMes(mesFinal ?? mesDe(data))}.`)
    }
    aoSalvar?.()
    aoFechar()
  }

  const seletorDoMes =
    podeMudarMes && mesDaData ? (
<div className="campo">
            <span>Descontar no mês</span>
            <div className="segmentado pequeno" role="radiogroup" aria-label="Mês em que o gasto desconta">
              {mesesConta.map((m) => {
                const ativo = (mesConta || mesDaData) === m
                return (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={ativo}
                    className={ativo ? 'ativo' : ''}
                    onClick={() => setMesConta(m === mesDaData ? '' : m)}
                  >
                    {tituloDoMes(m, mesAtual)}
                  </button>
                )
              })}
            </div>
            <label className="outro-mes">
              <span>Outro mês</span>
              <select
                value={mesConta || mesDaData}
                onChange={(e) => setMesConta(e.target.value === mesDaData ? '' : e.target.value)}
                aria-label="Escolher qualquer mês"
              >
                {todosOsMeses.map((m) => (
                  <option key={m} value={m}>
                    {tituloDoMes(m)}
                  </option>
                ))}
              </select>
            </label>
            {mesFinal && (
              <small className="nota">
                Comprado em {nomeDoMes(mesDaData)}, mas entra nos gastos de {nomeDoMes(mesFinal)}.
              </small>
            )}
          </div>
    ) : null

  const titulo = recEditada
    ? 'Editar gasto de todo mês'
    : gastoEditado
      ? gastoEditado.tipo === 'parcela'
        ? 'Editar compra parcelada'
        : 'Editar gasto'
      : 'Novo gasto'

  return (
    <Folha titulo={titulo} aoFechar={aoFechar}>
      <form className="form-gasto" onSubmit={salvar} noValidate>
        <label className="campo-valor">
          <span>{tipo === 'parcelado' ? 'Total da compra' : 'Valor'}</span>
          <div>
            <span className="campo-valor-moeda">R$</span>
            <input
              inputMode="decimal"
              placeholder="0,00"
              value={valorTexto}
              onChange={(e) => setValorTexto(e.target.value.replace(/[^\d.,]/g, ''))}
              autoFocus={!editando}
              aria-label="Valor"
            />
          </div>
          {textoParcelas && <small className="destaque-parcelas">{textoParcelas}</small>}
        </label>

        {!editando && completo && (
          <div className="segmentado" role="radiogroup" aria-label="Tipo">
            {TIPOS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={tipo === t.id}
                className={tipo === t.id ? 'ativo' : ''}
                onClick={() => setTipo(t.id)}
              >
                {t.rotulo}
              </button>
            ))}
          </div>
        )}

        <label className="campo">
          <span>{completo ? 'Descrição' : 'O que você comprou?'}</span>
          <input
            value={descricao}
            onChange={(e) => mudarDescricao(e.target.value)}
            placeholder="Ex.: Uber, Mercado"
            autoCapitalize="sentences"
            enterKeyHint="done"
          />
        </label>
        {!editando && recentes.length > 0 && (
          <div className="chips chips-recentes" aria-label="Recentes">
            {recentes.map((r) => (
              <button
                key={r.descricao}
                type="button"
                className={`chip${descricao === r.descricao ? ' ativo' : ''}`}
                onClick={() => escolherRecente(r)}
              >
                {r.descricao}
                {r.valor_centavos !== null && <small>{formatarReais(r.valor_centavos)}</small>}
              </button>
            ))}
          </div>
        )}

        {!completo && (
          <>
            <div className="ajustes-rapidos" aria-label="Ajustes">
              <button
                type="button"
                className={`ajuste${aberto === 'categoria' ? ' ativo' : ''}`}
                onClick={() => setAberto(aberto === 'categoria' ? null : 'categoria')}
              >
                <IconeCategoria nome={categoriaFinal} tamanho={15} />
                {categoriaFinal}
              </button>
              {aba === 'nubank' ? (
                <button
                  type="button"
                  className="ajuste"
                  onClick={() => {
                    setForma(forma === 'debito' ? 'credito' : 'debito')
                    setFormaEscolhida(true)
                  }}
                  title="Tocar troca entre crédito e débito"
                >
                  {forma === 'debito' ? 'Débito' : 'Crédito'}
                </button>
              ) : (
                <button
                  type="button"
                  className="ajuste"
                  onClick={() => setCarteira(carteiraAtual === 'refeicao' ? 'mobilidade' : 'refeicao')}
                  title="Tocar troca entre Refeição e Mobilidade"
                >
                  {CARTEIRAS.find((c) => c.id === carteiraAtual)!.nome}
                </button>
              )}
              {podeMudarMes && mesDaData && (
                <button
                  type="button"
                  className={`ajuste${aberto === 'mes' ? ' ativo' : ''}${mesFinal ? ' destaque' : ''}`}
                  onClick={() => setAberto(aberto === 'mes' ? null : 'mes')}
                >
                  <IconeCalendario tamanho={15} />
                  {tituloDoMes(mesFinal ?? mesDaData, mesAtual)}
                </button>
              )}
              <button type="button" className="ajuste ajuste-mais" onClick={() => setCompleto(true)} aria-label="Mais opções" title="Mais opções">
                •••
              </button>
            </div>
            {aberto === 'categoria' && (
              <div className="chips chips-categorias ajuste-painel">
                {CATEGORIAS.map((c) => (
                  <button
                    key={c.nome}
                    type="button"
                    className={`chip chip-categoria${categoriaFinal === c.nome ? ' ativo' : ''}`}
                    onClick={() => {
                      setCategoria(c.nome)
                      setCategoriaEscolhida(true)
                      setAberto(null)
                    }}
                  >
                    <IconeCategoria nome={c.nome} tamanho={14} />
                    {c.nome}
                  </button>
                ))}
              </div>
            )}
            {aberto === 'mes' && <div className="ajuste-painel">{seletorDoMes}</div>}
            <p className="ajustes-dica">
              {data === hoje ? `Hoje${hora ? `, ${hora}` : ''}` : dataCurta(data)} · toque num botão para mudar
            </p>
          </>
        )}

        {completo && (
          <>
        {tipo === 'parcelado' && (
          <div className="campo">
            <span>Parcelas</span>
            <div className="contador">
              <button type="button" aria-label="Menos parcelas" onClick={() => setParcelas((p) => Math.max(2, p - 1))}>
                −
              </button>
              <strong>{parcelas}x</strong>
              <button type="button" aria-label="Mais parcelas" onClick={() => setParcelas((p) => Math.min(48, p + 1))}>
                +
              </button>
            </div>
          </div>
        )}

        {ocorrencia && (
          <label className="campo">
            <span>Data em {nomeDoMes(mesDe(ocorrencia.data))} (só neste mês)</span>
            <input
              type="date"
              value={dataNoMesAberto}
              min={`${mesDe(ocorrencia.data)}-01`}
              max={dataNoMes(mesDe(ocorrencia.data), 31)}
              onChange={(e) => setDataNoMesAberto(e.target.value)}
            />
          </label>
        )}
        {recEditada ? (
          <label className="campo">
            <span>Dia do mês em que cai (todo mês)</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              value={dia}
              onChange={(e) => setDia(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
            />
          </label>
        ) : (
          <div className={tipo === 'uma' && gastoEditado?.tipo !== 'parcela' ? 'campos-lado' : undefined}>
            <label className="campo">
              <span>{tipo === 'parcelado' ? 'Data da compra' : tipo === 'todo_mes' ? 'Primeira vez' : 'Data'}</span>
              <input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
            </label>
            {tipo === 'uma' && gastoEditado?.tipo !== 'parcela' && (
              <label className="campo">
                <span>Horário</span>
                <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
              </label>
            )}
          </div>
        )}

        {seletorDoMes}

        {tipo === 'todo_mes' && !recEditada && /^\d{4}-\d{2}-\d{2}$/.test(data) && (
          <p className="nota">
            Cai todo dia {diaDe(data)}, a partir de {tituloDoMes(mesDe(data), mesAtual).toLowerCase()} (no último dia,
            nos meses mais curtos).
          </p>
        )}
        {recEditada && (
          <p className="nota">
            A mudança vale de {tituloDoMes(aPartirDe, mesAtual).toLowerCase()} em diante. Os meses anteriores não
            mudam.
          </p>
        )}
        {gastoEditado?.tipo === 'parcela' && !grupoCompleto && (
          <p className="nota">
            Parcela {gastoEditado.parcela_numero} de {gastoEditado.parcela_total}. As outras parcelas desta compra
            não estão no app, então só esta é editada.
          </p>
        )}

        <label className="campo">
          <span>Observação (opcional)</span>
          <input
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder="Ex.: pago com o salário, Pix da mãe"
            maxLength={120}
          />
        </label>
        {sugestoesObs.length > 0 && (
          <div className="chips" aria-label="Sugestões de observação">
            {sugestoesObs.map((o) => (
              <button
                key={o}
                type="button"
                className={`chip${observacao === o ? ' ativo' : ''}`}
                onClick={() => setObservacao(observacao === o ? '' : o)}
              >
                {o}
              </button>
            ))}
          </div>
        )}

        {aba === 'nubank' && (
          <button
            type="button"
            className={`botao-dinheiro${dinheiroAParte ? ' ativo' : ''}`}
            aria-pressed={dinheiroAParte}
            onClick={() => setDinheiroAParte((v) => !v)}
          >
            <span className="botao-dinheiro-icone">
              {dinheiroAParte ? <IconeCheck tamanho={18} /> : <IconeCarteira tamanho={18} />}
            </span>
            <span>
              Paguei com dinheiro à parte
              <small>Fica na lista, mas não entra no livre para gastar nem na barra do card.</small>
            </span>
          </button>
        )}

        <label className="alternar">
          <input type="checkbox" checked={separado} onChange={(e) => setSeparado(e.target.checked)} />
          <span>
            Gasto à parte
            <small>Aparece separado e não soma com os outros gastos do mês (mas desconta do livre).</small>
          </span>
        </label>

        {aba === 'caju' && !recEditada && tipo !== 'todo_mes' && (
          <div className="campo">
            <span>Carteira do Caju</span>
            <div className="segmentado pequeno" role="radiogroup" aria-label="Carteira do Caju">
              {CARTEIRAS.map((c) => {
                const ativa = (carteira ?? carteiraDe({ categoria: categoria || sugerirCategoria(descricao) })) === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={ativa}
                    className={ativa ? 'ativo' : ''}
                    onClick={() => setCarteira(c.id)}
                  >
                    {c.nome}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {aba === 'nubank' && (
          <div className="campo">
            <span>Forma</span>
            <div className="segmentado pequeno" role="radiogroup" aria-label="Crédito ou débito">
              {(['credito', 'debito'] as Forma[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={forma === f}
                  className={forma === f ? 'ativo' : ''}
                  onClick={() => {
                    setForma(f)
                    setFormaEscolhida(true)
                  }}
                >
                  {f === 'credito' ? 'Crédito' : 'Débito'}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="campo">
          <span>Categoria</span>
          <div className="chips chips-categorias">
            {CATEGORIAS.map((c) => (
              <button
                key={c.nome}
                type="button"
                className={`chip chip-categoria${categoria === c.nome ? ' ativo' : ''}`}
                onClick={() => {
                  setCategoria(c.nome)
                  setCategoriaEscolhida(true)
                }}
              >
                <IconeCategoria nome={c.nome} tamanho={15} /> {c.nome}
              </button>
            ))}
          </div>
        </div>

          </>
        )}

        {erro && <p className="erro">{erro}</p>}

        <button type="submit" className={`botao-principal botao-${aba}`} disabled={salvando}>
          {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Salvar gasto'}
        </button>
      </form>
    </Folha>
  )
}
