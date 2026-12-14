// Avisos de dinheiro da tela Hoje: limite perto ou estourado, gasto acima do ritmo, fatura e
// o recebido / depósito do mês que ainda não foi colocado. Testes em avisos.test.ts.

import type { Aba, Dados } from '../data/types'
import { depositosDoMes, recebidoDoMes } from './calculos'
import { dataCurta, diaDe, diasNoMes, mesDe, somarMeses } from './datas'
import { progressoMeta } from './caixinha'
import { cajuAtivo } from './caju'
import { faturaDoMes } from './fatura'
import { formatarReais } from './dinheiro'
import { usoDosLimites } from './extras'
import { ritmoDoMes } from './ritmo'

export interface AvisoDinheiro {
  chave: string
  titulo: string
  texto: string
  /** Para onde o toque leva. */
  rota: string
  grave: boolean
}

const NOME: Record<Aba, string> = { nubank: 'Nubank', caju: 'Caju' }

export function avisosDinheiro(dados: Dados, hoje: string): AvisoDinheiro[] {
  const mes = mesDe(hoje)
  const avisos: AvisoDinheiro[] = []

  if (recebidoDoMes(dados, mes) <= 0) {
    avisos.push({ chave: 'recebido', titulo: 'Nubank', texto: 'Coloque o recebido do mês para ver o livre para gastar', rota: '/nubank/detalhes', grave: false })
  }
  if (cajuAtivo(mes) && depositosDoMes(dados, mes).length === 0) {
    avisos.push({ chave: 'deposito', titulo: 'Caju', texto: 'Registre o depósito do Caju deste mês', rota: '/caju/detalhes', grave: false })
  }

  for (const aba of (cajuAtivo(mes) ? ['nubank', 'caju'] : ['nubank']) as Aba[]) {
    for (const u of usoDosLimites(dados, aba, mes, hoje)) {
      if (u.situacao === 'ok') continue
      avisos.push({
        chave: `limite-${aba}-${u.limite.categoria}`,
        titulo: `${u.limite.categoria} · ${NOME[aba]}`,
        texto:
          u.situacao === 'passou'
            ? `Passou ${formatarReais(-u.restante)} do limite de ${formatarReais(u.limite.valor_centavos)}`
            : `Restam ${formatarReais(u.restante)} do limite de ${formatarReais(u.limite.valor_centavos)}`,
        rota: `/${aba}/detalhes`,
        grave: u.situacao === 'passou',
      })
    }
    const r = ritmoDoMes(dados, aba, mes, hoje)
    // Só avisa a partir do 5º dia (no começo do mês, uma compra maior já passa do ritmo).
    if (r && r.delta > 0 && r.diaAtual >= 5) {
      avisos.push({
        chave: `ritmo-${aba}`,
        titulo: `Ritmo do ${NOME[aba]}`,
        texto:
          r.porDiaDaqui === null
            ? 'O dinheiro do dia a dia deste mês acabou'
            : `${formatarReais(r.delta)} acima do ritmo · até ${formatarReais(r.porDiaDaqui)}/dia daqui pra frente`,
        rota: `/${aba}/detalhes`,
        grave: r.porDiaDaqui === null,
      })
    }
  }

  // Fatura do Nubank fechada e não paga: avisa nos 5 dias antes de vencer (e se venceu).
  const fatura = faturaDoMes(dados, somarMeses(mes, -1), hoje)
  if (fatura.total > 0 && !fatura.paga && fatura.diasParaVencer <= 5 && fatura.diasParaVencer >= -3) {
    avisos.push({
      chave: 'fatura',
      titulo: `Fatura do Nubank · ${formatarReais(fatura.total)}`,
      texto:
        fatura.diasParaVencer > 0
          ? `Vence em ${fatura.diasParaVencer} ${fatura.diasParaVencer === 1 ? 'dia' : 'dias'} (${dataCurta(fatura.vence)})`
          : fatura.diasParaVencer === 0
            ? 'Vence hoje'
            : `Venceu em ${dataCurta(fatura.vence)}. Já pagou? Toque em Paguei a fatura no Nubank.`,
      rota: '/nubank',
      grave: fatura.diasParaVencer <= 1,
    })
  }

  // Meta da caixinha: nos últimos 10 dias do mês, lembra quanto falta depositar neste mês.
  const meta = dados.metaCaixinha
  if (meta && diasNoMes(mes) - diaDe(hoje) < 10) {
    const p = progressoMeta(dados, meta, hoje)
    const faltaNoMes = p.porMes - Math.max(0, p.noMes)
    if (!p.atingida && !p.atrasada && faltaNoMes > 0) {
      avisos.push({
        chave: 'meta-caixinha',
        titulo: `Caixinha${meta.nome ? ` · ${meta.nome}` : ''}`,
        texto: `Deposite ${formatarReais(faltaNoMes)} este mês para chegar na meta`,
        rota: '/caixinha',
        grave: false,
      })
    }
  }

  return avisos.sort((a, b) => Number(b.grave) - Number(a.grave))
}
