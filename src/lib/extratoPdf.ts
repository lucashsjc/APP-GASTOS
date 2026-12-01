// PDF do extrato do mês, no visual do app (faixa vinho, destaques em vermelho). Feito no próprio
// navegador com a biblioteca jsPDF, carregada só quando o botão é tocado.

import type { ExtratoMes, LinhaExtrato } from './extratoMes'
import { formatarReais } from './dinheiro'

const COR = {
  fundoTopo: [26, 10, 14] as const,
  vinho: [92, 20, 34] as const,
  vermelho: [236, 58, 82] as const,
  rosa: [255, 214, 220] as const,
  texto: [24, 24, 27] as const,
  suave: [113, 113, 122] as const,
  linha: [228, 228, 231] as const,
  zebra: [250, 246, 247] as const,
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** A fonte padrão do PDF não tem o sinal de menos tipográfico nem alguns espaços: troca por equivalentes. */
const limpar = (t: string) => t.replace(/\u2212/g, '-').replace(/[\u00a0\u202f]/g, ' ')
const reais = (c: number) => limpar(formatarReais(c))

function tituloDoDia(data: string): string {
  const [a, m, d] = data.split('-').map(Number)
  const semana = SEMANA[new Date(a, m - 1, d).getDay()]
  return `${d} de ${MESES[m - 1]} · ${semana}`
}

export async function gerarPdfExtrato(e: ExtratoMes, opcoes: { usuario: string; geradoEm: string }): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const L = 210
  const A = 297
  const M = 16
  const cartao = e.aba === 'nubank' ? 'Nubank' : 'Caju'
  const [ano, mesNum] = e.mes.split('-').map(Number)
  const nomeMes = `${MESES[mesNum - 1]} de ${ano}`

  const cor = (c: readonly number[], tipo: 'fill' | 'text' | 'draw' = 'text') => {
    if (tipo === 'fill') doc.setFillColor(c[0], c[1], c[2])
    else if (tipo === 'draw') doc.setDrawColor(c[0], c[1], c[2])
    else doc.setTextColor(c[0], c[1], c[2])
  }
  const texto = (t: string, x: number, y: number, o?: { tam?: number; negrito?: boolean; c?: readonly number[]; alinhar?: 'right' | 'center' }) => {
    doc.setFont('helvetica', o?.negrito ? 'bold' : 'normal')
    doc.setFontSize(o?.tam ?? 10)
    cor(o?.c ?? COR.texto)
    doc.text(limpar(t), x, y, o?.alinhar ? { align: o.alinhar } : undefined)
  }
  const cortar = (t: string, largura: number, tam: number, negrito = false) => {
    doc.setFont('helvetica', negrito ? 'bold' : 'normal')
    doc.setFontSize(tam)
    let s = limpar(t)
    if (doc.getTextWidth(s) <= largura) return s
    while (s.length > 1 && doc.getTextWidth(s + '…') > largura) s = s.slice(0, -1)
    return s + '…'
  }

  // ---------- Topo: faixa escura com o brilho vinho, a marca e o total ----------
  cor(COR.fundoTopo, 'fill')
  doc.rect(0, 0, L, 58, 'F')
  cor(COR.vinho, 'fill')
  doc.circle(L * 0.72, -6, 46, 'F')
  cor(COR.fundoTopo, 'fill')
  doc.rect(0, 58, L, 4, 'F')
  // Marca do app: dois quadradinhos arredondados.
  cor(COR.vermelho, 'fill')
  doc.roundedRect(M, 14, 7, 7, 1.8, 1.8, 'F')
  doc.setFillColor(255, 255, 255)
  doc.roundedRect(M + 3.2, 17.2, 7, 7, 1.8, 1.8, 'F')
  texto('MINHA ROTINA', M + 14, 18.2, { tam: 8, negrito: true, c: COR.vermelho })
  texto(opcoes.usuario, M + 14, 23, { tam: 8, c: [190, 190, 196] })
  texto(`Extrato · ${cartao}`, M, 38, { tam: 22, negrito: true, c: [255, 255, 255] })
  texto(nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1), M, 46, { tam: 11, c: COR.rosa })
  texto('Total gasto no mês', L - M, 32, { tam: 9, c: [200, 200, 205], alinhar: 'right' })
  texto(reais(e.total), L - M, 43, { tam: 24, negrito: true, c: [255, 255, 255], alinhar: 'right' })

  // ---------- Cards de resumo ----------
  let y = 72
  const maior = e.linhas.filter((l) => !l.foraDoTotal).reduce<LinhaExtrato | null>((m, l) => (!m || l.valor > m.valor ? l : m), null)
  const dias = new Set(e.linhas.filter((l) => !l.foraDoTotal).map((l) => l.data)).size
  const cards: [string, string, string][] = [
    ['Gastos', String(e.quantidade), e.quantidade === 1 ? 'lançamento' : 'lançamentos'],
    ['Onde mais gastou', e.porCategoria[0]?.categoria ?? '-', e.porCategoria[0] ? `${reais(e.porCategoria[0].total)} · ${e.porCategoria[0].percentual}%` : ''],
    ['Maior gasto', maior ? reais(maior.valor) : '-', maior?.descricao ?? ''],
    ['Média por dia com gasto', dias ? reais(Math.round(e.total / dias)) : '-', `${dias} ${dias === 1 ? 'dia' : 'dias'}`],
  ]
  const lc = (L - 2 * M - 3 * 4) / 4
  cards.forEach(([rot, valor, sub], i) => {
    const x = M + i * (lc + 4)
    cor(COR.zebra, 'fill')
    doc.roundedRect(x, y, lc, 24, 3, 3, 'F')
    cor(COR.vermelho, 'fill')
    doc.rect(x, y + 4, 1.2, 16, 'F')
    texto(cortar(rot, lc - 8, 8), x + 5, y + 7, { tam: 8, c: COR.suave })
    texto(cortar(valor, lc - 8, 13, true), x + 5, y + 14.5, { tam: 13, negrito: true })
    texto(cortar(sub, lc - 8, 8), x + 5, y + 20, { tam: 8, c: COR.suave })
  })
  y += 34

  // ---------- Por categoria: barras horizontais ----------
  if (e.porCategoria.length) {
    texto('Por categoria', M, y, { tam: 13, negrito: true })
    y += 6
    const cats = e.porCategoria.slice(0, 6)
    const maiorCat = cats[0].total || 1
    const xBarra = M + 42
    const lBarra = L - M - 34 - xBarra
    for (const c of cats) {
      texto(cortar(c.categoria, 38, 9), M, y + 3.6, { tam: 9 })
      cor(COR.linha, 'fill')
      doc.roundedRect(xBarra, y, lBarra, 5, 1.2, 1.2, 'F')
      cor(COR.vermelho, 'fill')
      doc.roundedRect(xBarra, y, Math.max(2.4, (c.total / maiorCat) * lBarra), 5, 1.2, 1.2, 'F')
      texto(`${reais(c.total)}  ${c.percentual}%`, L - M, y + 3.6, { tam: 9, negrito: true, alinhar: 'right' })
      y += 8
    }
    if (e.porCategoria.length > cats.length) {
      const resto = e.porCategoria.length - cats.length
      texto(`+ ${resto} ${resto === 1 ? 'outra categoria' : 'outras categorias'} na lista abaixo`, M, y + 1, { tam: 8, c: COR.suave })
      y += 6
    }
    y += 4
  }

  // ---------- Lista de gastos por dia ----------
  // Sem nenhum horário no mês, a coluna Hora some e a descrição ganha o espaço.
  const comHora = e.linhas.some((l) => l.hora)
  const colunas = { hora: M + 2, desc: comHora ? M + 16 : M + 2, cat: M + 84, det: M + 120, valor: L - M - 2 }
  let continuacao = false
  const cabecalhoTabela = () => {
    texto(continuacao ? 'Todos os gastos (continuação)' : 'Todos os gastos', M, y, { tam: 13, negrito: true })
    continuacao = true
    y += 6
    cor(COR.fundoTopo, 'fill')
    doc.roundedRect(M, y, L - 2 * M, 7, 1.5, 1.5, 'F')
    const op = { tam: 8, negrito: true, c: [255, 255, 255] as const }
    if (comHora) texto('Hora', colunas.hora, y + 4.7, op)
    texto('Descrição', colunas.desc, y + 4.7, op)
    texto('Categoria', colunas.cat, y + 4.7, op)
    texto(e.aba === 'nubank' ? 'Forma' : 'Carteira', colunas.det, y + 4.7, op)
    texto('Valor', colunas.valor, y + 4.7, { ...op, alinhar: 'right' })
    y += 9
  }
  const novaPagina = () => {
    doc.addPage()
    y = 18
    cabecalhoTabela()
  }
  if (y > A - 60) novaPagina()
  else cabecalhoTabela()

  if (!e.linhas.length) {
    texto('Nenhum gasto neste mês.', M, y + 6, { tam: 10, c: COR.suave })
  }
  let dia = ''
  let zebra = false
  for (const l of e.linhas) {
    if (l.data !== dia) {
      // O título do dia não fica sozinho no fim da página: precisa caber com pelo menos um gasto.
      if (y > A - 40) novaPagina()
      dia = l.data
      y += 2
      texto(tituloDoDia(l.data), M + 2, y + 3.5, { tam: 9, negrito: true, c: COR.vermelho })
      y += 6
      zebra = false
    }
    if (y > A - 24) novaPagina()
    if (zebra) {
      cor(COR.zebra, 'fill')
      doc.rect(M, y - 1, L - 2 * M, 7, 'F')
    }
    zebra = !zebra
    const cinza = l.foraDoTotal ? COR.suave : COR.texto
    if (comHora) texto(l.hora || '', colunas.hora, y + 3.6, { tam: 8.5, c: COR.suave })
    texto(cortar(l.descricao + (l.foraDoTotal ? ' (à parte)' : ''), colunas.cat - colunas.desc - 3, 9, true), colunas.desc, y + 3.6, { tam: 9, negrito: true, c: cinza })
    texto(cortar(l.categoria, colunas.det - colunas.cat - 3, 8.5), colunas.cat, y + 3.6, { tam: 8.5, c: COR.suave })
    texto(cortar(l.detalhe, colunas.valor - colunas.det - 24, 8.5), colunas.det, y + 3.6, { tam: 8.5, c: COR.suave })
    texto(`-${reais(l.valor)}`, colunas.valor, y + 3.6, { tam: 9, negrito: true, c: cinza, alinhar: 'right' })
    y += 7
  }

  // Total no fim da lista.
  if (e.linhas.length) {
    if (y > A - 30) novaPagina()
    y += 2
    cor(COR.vermelho, 'draw')
    doc.setLineWidth(0.4)
    doc.line(M, y, L - M, y)
    texto(`Total de ${MESES[mesNum - 1]}`, M + 2, y + 6, { tam: 11, negrito: true })
    texto(reais(e.total), L - M - 2, y + 6, { tam: 11, negrito: true, alinhar: 'right' })
    if (e.foraDoTotal > 0) {
      texto(`À parte (fora do total): ${reais(e.foraDoTotal)}`, M + 2, y + 12, { tam: 8.5, c: COR.suave })
    }
  }

  // ---------- Rodapé em todas as páginas ----------
  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p)
    cor(COR.linha, 'draw')
    doc.setLineWidth(0.2)
    doc.line(M, A - 14, L - M, A - 14)
    texto(`Gerado em ${opcoes.geradoEm} pelo app Minha rotina`, M, A - 9, { tam: 7.5, c: COR.suave })
    texto(`Página ${p} de ${paginas}`, L - M, A - 9, { tam: 7.5, c: COR.suave, alinhar: 'right' })
  }

  return doc.output('blob')
}
