import { describe, expect, it } from 'vitest'
import { cajuAtivo } from './caju'

describe('fim do Caju', () => {
  it('vale até janeiro de 2027 e acaba em fevereiro', () => {
    expect(cajuAtivo('2026-12')).toBe(true)
    expect(cajuAtivo('2027-01')).toBe(true)
    expect(cajuAtivo('2027-02')).toBe(false)
  })
})

describe('avisos depois do Caju', () => {
  it('em fevereiro de 2027 não pede mais o depósito do Caju', async () => {
    const { avisosDinheiro } = await import('./avisos')
    const dados = { gastos: [], recorrencias: [], recebidos: [], depositos: [] }
    const chaves = (hoje: string) => avisosDinheiro(dados, hoje).map((a) => a.chave)
    expect(chaves('2027-01-10')).toContain('deposito')
    expect(chaves('2027-02-10')).not.toContain('deposito')
  })
})
