// Extrato do mês para baixar (PDF e Excel): todos os gastos de um cartão no mês, com os totais por
// categoria. Testes em extratoMes.test.ts.

import type { Aba, Dados, Gasto } from '../data/types'
import { CARTEIRAS, carteiraDe, certosDoMes, outrosDoMes, type Certo } from './calculos'
import { somar } from './dinheiro'
import type { AbaXlsx } from './xlsx'

export interface LinhaExtrato {
  data: string
  hora: string
  descricao: string
  categoria: string
  /** Nubank: Crédito/Débito (+ fixo ou parcela). Caju: a carteira. */
  detalhe: string
  valor: number
  pago: boolean
  /** Fica fora do total do mês (gasto "à parte" ou pago com dinheiro à parte). */
  foraDoTotal: boolean
  /** Nubank: pago com dinheiro à parte (no PDF, em amarelo). */
  dinheiroAParte: boolean
  observacao: string
}

export interface ExtratoMes {
  aba: Aba
  mes: string
  linhas: LinhaExtrato[]
  total: number
  quantidade: number
  porCategoria: { categoria: string; total: number; percentual: number }[]
  /** Soma do que ficou fora do total (à parte). */
  foraDoTotal: number
}

function detalheDe(aba: Aba, item: Certo | Gasto): string {
  if (aba === 'caju') return CARTEIRAS.find((c) => c.id === carteiraDe(item))!.nome
  const forma = item.forma === 'debito' ? 'Débito' : 'Crédito'
  if (item.parcela_numero && item.parcela_total) return `${forma} · parcela ${item.parcela_numero}/${item.parcela_total}`
  if ('chave' in item && item.recorrencia) return `${forma} · todo mês`
  return forma
}

export function extratoDoMes(dados: Dados, aba: Aba, mes: string, hoje: string): ExtratoMes {
  const itens: (Certo | Gasto)[] = [...certosDoMes(dados, aba, mes, hoje), ...outrosDoMes(dados, aba, mes)]
  const linhas: LinhaExtrato[] = itens
    .map((i) => ({
      data: i.data,
      hora: ('chave' in i ? i.gasto?.hora : i.hora) ?? '',
      descricao: i.descricao,
      categoria: i.categoria,
      detalhe: detalheDe(aba, i),
      valor: i.valor_centavos,
      pago: aba === 'caju' ? true : i.pago,
      foraDoTotal: i.separado || (aba === 'nubank' && i.dinheiro_a_parte),
      dinheiroAParte: aba === 'nubank' && i.dinheiro_a_parte,
      observacao: i.observacao ?? '',
    }))
    .sort((a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora))
  const contam = linhas.filter((l) => !l.foraDoTotal)
  const total = somar(contam.map((l) => l.valor))
  const mapa = new Map<string, number>()
  for (const l of contam) mapa.set(l.categoria, (mapa.get(l.categoria) ?? 0) + l.valor)
  const porCategoria = [...mapa.entries()]
    .map(([categoria, t]) => ({ categoria, total: t, percentual: total ? Math.round((t / total) * 100) : 0 }))
    .sort((a, b) => b.total - a.total)
  return {
    aba,
    mes,
    linhas,
    total,
    quantidade: contam.length,
    porCategoria,
    foraDoTotal: somar(linhas.filter((l) => l.foraDoTotal).map((l) => l.valor)),
  }
}

/** As duas abas da planilha: os gastos do mês e o resumo por categoria. */
export function extratoEmXlsx(e: ExtratoMes, nomeDoMes: string): AbaXlsx[] {
  const cartao = e.aba === 'nubank' ? 'Nubank' : 'Caju'
  return [
    {
      nome: 'Extrato',
      colunas: ['Data', 'Horário', 'Descrição', 'Categoria', e.aba === 'nubank' ? 'Forma' : 'Carteira', 'Valor', 'Pago', 'Conta no total', 'Observação'],
      linhas: e.linhas.map((l) => [
        { data: l.data },
        l.hora,
        l.descricao,
        l.categoria,
        l.detalhe,
        { centavos: l.valor },
        l.pago ? 'Sim' : 'Não',
        l.foraDoTotal ? 'Não (à parte)' : 'Sim',
        l.observacao,
      ]),
    },
    {
      nome: 'Resumo',
      colunas: ['Categoria', 'Total', '% do mês'],
      linhas: [
        ...e.porCategoria.map((c) => [c.categoria, { centavos: c.total }, `${c.percentual}%`]),
        [`Total de ${nomeDoMes} (${cartao})`, { centavos: e.total }, '100%'],
        ...(e.foraDoTotal > 0 ? [['À parte (fora do total)', { centavos: e.foraDoTotal }, ''] as AbaXlsx['linhas'][number]] : []),
      ],
    },
  ]
}
