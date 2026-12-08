// Caixinha: dinheiro guardado à parte, com a descrição de cada depósito (de onde veio) e de cada
// retirada. Não mexe no livre do mês. Testes em caixinha.test.ts.

import type { Dados, Guardado, MetaCaixinha } from '../data/types'
import { mesDe } from './datas'
import { somar } from './dinheiro'

export interface MesDaCaixinha {
  mes: string
  /** Depositado − retirado no mês. */
  liquido: number
  /** Do mais recente para o mais antigo. */
  movimentos: Guardado[]
}

export interface ResumoCaixinha {
  /** O que está na caixinha agora (depósitos − retiradas). */
  total: number
  depositado: number
  retirado: number
  /** Movimentos por mês, do mais recente para o mais antigo. */
  historico: MesDaCaixinha[]
}

const sinal = (g: Guardado) => (g.tipo === 'guardar' ? g.valor_centavos : -g.valor_centavos)
const quando = (g: Guardado) => g.criado_em ?? `${g.mes}-01`

export function resumoCaixinha(dados: Dados): ResumoCaixinha {
  const movimentos = dados.guardados ?? []
  const porMes = new Map<string, Guardado[]>()
  for (const g of movimentos) porMes.set(g.mes, [...(porMes.get(g.mes) ?? []), g])
  return {
    total: somar(movimentos.map(sinal)),
    depositado: somar(movimentos.filter((g) => g.tipo === 'guardar').map((g) => g.valor_centavos)),
    retirado: somar(movimentos.filter((g) => g.tipo === 'retirar').map((g) => g.valor_centavos)),
    historico: [...porMes.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([mes, lista]) => ({
        mes,
        liquido: somar(lista.map(sinal)),
        movimentos: [...lista].sort((a, b) => quando(b).localeCompare(quando(a))),
      })),
  }
}

export type PlanoDesejo =
  | { tipo: 'cabe'; sobra: number }
  | { tipo: 'caixinha'; sobra: number }
  | { tipo: 'juntando' }
  | { tipo: 'falta'; falta: number }

/** Como dá para comprar: com o livre deste mês, com o que está na caixinha, ou quanto ainda falta. */
export function planoDoDesejo(valor: number, livre: number, naCaixinha: number): PlanoDesejo {
  if (livre >= valor) return { tipo: 'cabe', sobra: livre - valor }
  if (naCaixinha >= valor) return { tipo: 'caixinha', sobra: naCaixinha - valor }
  const falta = valor - Math.max(0, livre) - Math.max(0, naCaixinha)
  return falta <= 0 ? { tipo: 'juntando' } : { tipo: 'falta', falta }
}

export interface ProgressoMeta {
  /** De 0 a 1. */
  fracao: number
  falta: number
  /** Meses que ainda dá para depositar, contando o atual, até o mês do prazo. */
  meses: number
  /** Quanto depositar por mês para chegar no prazo (0 quando já chegou). */
  porMes: number
  /** Depositado (menos retirado) no mês atual. */
  noMes: number
  atingida: boolean
  /** Passou do prazo sem chegar no valor. */
  atrasada: boolean
}

/** Quanto falta para a meta e quanto depositar por mês até o prazo. */
export function progressoMeta(dados: Dados, meta: MetaCaixinha, hoje: string): ProgressoMeta {
  const total = resumoCaixinha(dados).total
  const atual = mesDe(hoje)
  const falta = Math.max(0, meta.valor_centavos - total)
  const meses = Math.max(0, mesesEntre(atual, meta.prazo) + 1)
  const noMes = somar((dados.guardados ?? []).filter((g) => g.mes === atual).map(sinal))
  return {
    fracao: Math.min(1, Math.max(0, total / meta.valor_centavos)),
    falta,
    meses,
    porMes: falta > 0 && meses > 0 ? Math.ceil(falta / meses) : 0,
    noMes,
    atingida: falta === 0,
    atrasada: falta > 0 && meses === 0,
  }
}

/** Quantos meses de `de` até `ate` (AAAA-MM); negativo se `ate` vem antes. */
function mesesEntre(de: string, ate: string): number {
  const [a1, m1] = de.split('-').map(Number)
  const [a2, m2] = ate.split('-').map(Number)
  return (a2 - a1) * 12 + (m2 - m1)
}
