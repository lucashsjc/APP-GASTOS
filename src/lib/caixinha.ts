// Caixinha: dinheiro guardado à parte, com a descrição de cada depósito (de onde veio) e de cada
// retirada. Não mexe no livre do mês. Testes em caixinha.test.ts.

import type { Dados, Guardado } from '../data/types'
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
