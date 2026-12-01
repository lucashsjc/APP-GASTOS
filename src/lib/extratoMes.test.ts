import { describe, expect, it } from 'vitest'
import { completarGasto } from '../data/completar'
import type { Dados, NovoGasto } from '../data/types'
import { extratoDoMes, extratoEmXlsx } from './extratoMes'

const gasto = (g: Partial<NovoGasto>, id: string) =>
  completarGasto(
    {
      aba: 'nubank',
      forma: 'credito',
      descricao: 'X',
      valor_centavos: 1000,
      data: '2026-11-01',
      categoria: 'Outros',
      tipo: 'unico',
      recorrencia_id: null,
      grupo_id: null,
      parcela_numero: null,
      parcela_total: null,
      caiu_manual: null,
      ...g,
    },
    id,
  )

const dados: Dados = {
  recebidos: [],
  recorrencias: [],
  depositos: [],
  gastos: [
    gasto({ descricao: 'Uber', categoria: 'Transporte', valor_centavos: 1500, data: '2026-11-03', hora: '08:10' }, 'a'),
    gasto({ descricao: 'Mercado', categoria: 'Mercado', valor_centavos: 8500, data: '2026-11-02', forma: 'debito' }, 'b'),
    gasto({ descricao: 'Show', categoria: 'Lazer', valor_centavos: 5000, data: '2026-11-04', separado: true }, 'c'),
    gasto({ descricao: 'Presente', categoria: 'Presentes', valor_centavos: 3000, data: '2026-11-05', dinheiro_a_parte: true }, 'e'),
    gasto({ descricao: 'Outro mês', valor_centavos: 999, data: '2026-10-30' }, 'd'),
  ],
}

describe('extrato do mês', () => {
  it('lista os gastos do mês em ordem de data, com totais por categoria sem os à parte', () => {
    const e = extratoDoMes(dados, 'nubank', '2026-11', '2026-11-30')
    expect(e.linhas.map((l) => l.descricao)).toEqual(['Mercado', 'Uber', 'Show', 'Presente'])
    expect(e.linhas.map((l) => l.dinheiroAParte)).toEqual([false, false, false, true])
    expect(e.linhas[0].detalhe).toBe('Débito')
    expect(e.linhas[1].hora).toBe('08:10')
    expect([e.total, e.quantidade, e.foraDoTotal]).toEqual([10000, 2, 8000])
    expect(e.porCategoria).toEqual([
      { categoria: 'Mercado', total: 8500, percentual: 85 },
      { categoria: 'Transporte', total: 1500, percentual: 15 },
    ])
  })

  it('monta a planilha com as abas Extrato e Resumo', () => {
    const abas = extratoEmXlsx(extratoDoMes(dados, 'nubank', '2026-11', '2026-11-30'), 'novembro')
    expect(abas.map((a) => a.nome)).toEqual(['Extrato', 'Resumo'])
    expect(abas[0].linhas).toHaveLength(4)
    expect(abas[1].linhas.at(-1)).toEqual(['À parte (fora do total)', { centavos: 8000 }, ''])
  })
})
