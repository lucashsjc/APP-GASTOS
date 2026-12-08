import { describe, expect, it } from 'vitest'
import type { Dados } from '../data/types'
import { resumoNubank } from './calculos'
import { planoDoDesejo, progressoMeta, resumoCaixinha } from './caixinha'

const dados: Dados = {
  recebidos: [{ id: 'r', aba: 'nubank', mes: '2026-11', valor_centavos: 200000 }],
  recorrencias: [],
  gastos: [],
  depositos: [],
  guardados: [
    { id: 'a', mes: '2026-10', valor_centavos: 50000, tipo: 'guardar', descricao: 'Sobra de outubro', criado_em: '2026-10-30T10:00:00Z' },
    { id: 'b', mes: '2026-11', valor_centavos: 30000, tipo: 'guardar', descricao: 'Presente da vó', criado_em: '2026-11-05T10:00:00Z' },
    { id: 'c', mes: '2026-11', valor_centavos: 10000, tipo: 'retirar', descricao: 'Tênis', criado_em: '2026-11-20T10:00:00Z' },
  ],
}

describe('caixinha', () => {
  it('soma depósitos menos retiradas, com o histórico por mês (mais recente primeiro)', () => {
    const r = resumoCaixinha(dados)
    expect([r.total, r.depositado, r.retirado]).toEqual([70000, 80000, 10000])
    expect(r.historico.map((h) => [h.mes, h.liquido])).toEqual([
      ['2026-11', 20000],
      ['2026-10', 50000],
    ])
    expect(r.historico[0].movimentos.map((m) => m.descricao)).toEqual(['Tênis', 'Presente da vó'])
  })

  it('não mexe no livre do mês', () => {
    expect(resumoNubank(dados, '2026-11', '2026-11-30').livre).toBe(200000)
  })

  it('compra futura: com o livre, com a caixinha, juntando os dois ou o que falta', () => {
    expect(planoDoDesejo(1000, 5000, 0)).toEqual({ tipo: 'cabe', sobra: 4000 })
    expect(planoDoDesejo(8000, 5000, 9000)).toEqual({ tipo: 'caixinha', sobra: 1000 })
    expect(planoDoDesejo(12000, 5000, 9000)).toEqual({ tipo: 'juntando' })
    expect(planoDoDesejo(20000, 5000, 9000)).toEqual({ tipo: 'falta', falta: 6000 })
  })

  it('meta: quanto falta e quanto depositar por mês até o prazo', () => {
    // Na caixinha: R$ 700. Meta: R$ 2.000 até março de 2027; em dezembro de 2026 faltam 4 meses (dez a mar).
    const p = progressoMeta(dados, { nome: 'Viagem', valor_centavos: 200000, prazo: '2027-03' }, '2026-12-10')
    expect([p.falta, p.meses, p.porMes, p.atingida, p.atrasada]).toEqual([130000, 4, 32500, false, false])
    expect(p.fracao).toBeCloseTo(0.35)
    expect(progressoMeta(dados, { nome: '', valor_centavos: 50000, prazo: '2027-03' }, '2026-12-10').atingida).toBe(true)
    expect(progressoMeta(dados, { nome: '', valor_centavos: 200000, prazo: '2026-11' }, '2026-12-10').atrasada).toBe(true)
  })
})
