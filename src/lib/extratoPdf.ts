// PDF do extrato do mês, no formato de extrato de banco: fundo branco, faixa roxa fina no topo, quadro
// de resumo, resumo por categoria e a tabela de lançamentos. Feito no próprio navegador com a
// biblioteca jsPDF, carregada só quando o botão é tocado.

import type { jsPDF as JsPDF } from 'jspdf'
import type { ExtratoMes } from './extratoMes'
import { formatarReais } from './dinheiro'

type Cor = readonly [number, number, number]

const COR = {
  roxo: [110, 35, 190],
  roxoClaro: [243, 236, 253],
  texto: [24, 24, 27],
  suave: [107, 107, 118],
  linha: [226, 226, 232],
  zebra: [249, 249, 251],
  caixa: [246, 246, 249],
  ambar: [176, 112, 8],
} satisfies Record<string, Cor>

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** A fonte padrão do PDF não tem o sinal de menos tipográfico nem alguns espaços: troca por equivalentes. */
const limpar = (t: string) => t.replace(/\u2212/g, '-').replace(/[\u00a0\u202f]/g, ' ')
const reais = (c: number) => limpar(formatarReais(c))
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

export async function gerarPdfExtrato(e: ExtratoMes, opcoes: { usuario: string; geradoEm: string }): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc: JsPDF = new jsPDF({ unit: 'mm', format: 'a4' })
  const L = 210
  const A = 297
  const M = 16
  const W = L - 2 * M
  const cartao = e.aba === 'nubank' ? 'Nubank' : 'Caju'
  const [ano, mesNum] = e.mes.split('-').map(Number)
  const periodo = `${MESES[mesNum - 1].charAt(0).toUpperCase()}${MESES[mesNum - 1].slice(1)} de ${ano}`
  const ultimoDia = new Date(ano, mesNum, 0).getDate()
  const mm = String(mesNum).padStart(2, '0')

  const preencher = (c: Cor) => doc.setFillColor(c[0], c[1], c[2])
  const traco = (c: Cor, largura = 0.2) => {
    doc.setDrawColor(c[0], c[1], c[2])
    doc.setLineWidth(largura)
  }
  const texto = (t: string, x: number, y: number, o?: { tam?: number; negrito?: boolean; c?: Cor; alinhar?: 'right' | 'center' }) => {
    doc.setFont('helvetica', o?.negrito ? 'bold' : 'normal')
    doc.setFontSize(o?.tam ?? 9)
    const c = o?.c ?? COR.texto
    doc.setTextColor(c[0], c[1], c[2])
    doc.text(limpar(t), x, y, o?.alinhar ? { align: o.alinhar } : undefined)
  }
  const cortar = (t: string, max: number, tam: number, negrito = false) => {
    doc.setFont('helvetica', negrito ? 'bold' : 'normal')
    doc.setFontSize(tam)
    let s = limpar(t)
    if (doc.getTextWidth(s) <= max) return s
    while (s.length > 1 && doc.getTextWidth(s + '…') > max) s = s.slice(0, -1)
    return s + '…'
  }

  // ---------- Cabeçalho ----------
  preencher(COR.roxo)
  doc.rect(0, 0, L, 4, 'F')
  doc.roundedRect(M, 13, 6, 6, 1.6, 1.6, 'F')
  texto('Minha rotina', M + 9, 17.6, { tam: 11, negrito: true, c: COR.roxo })
  texto('Extrato mensal', M, 30, { tam: 18, negrito: true })
  texto(`Cartão ${cartao}`, M, 36.5, { tam: 10, c: COR.suave })

  const xd = L - M
  texto('Período', xd, 16, { tam: 7.5, c: COR.suave, alinhar: 'right' })
  texto(`01/${mm}/${ano} a ${ultimoDia}/${mm}/${ano}`, xd, 20.5, { tam: 9.5, negrito: true, alinhar: 'right' })
  texto('Titular', xd, 27, { tam: 7.5, c: COR.suave, alinhar: 'right' })
  texto(opcoes.usuario, xd, 31.5, { tam: 9.5, negrito: true, alinhar: 'right' })
  texto(`Emitido em ${opcoes.geradoEm}`, xd, 36.5, { tam: 7.5, c: COR.suave, alinhar: 'right' })

  traco(COR.linha, 0.3)
  doc.line(M, 42, L - M, 42)

  // ---------- Quadro de resumo ----------
  let y = 48
  const maior = e.porCategoria[0]
  const quadros: [string, string, string][] = [
    ['Total gasto no mês', reais(e.total), periodo],
    ['Lançamentos', String(e.quantidade), e.quantidade === 1 ? 'gasto' : 'gastos'],
    ['Maior categoria', maior?.categoria ?? '-', maior ? `${reais(maior.total)} (${maior.percentual}%)` : ''],
    e.foraDoTotal > 0
      ? ['Fora do total', reais(e.foraDoTotal), 'gastos à parte']
      : ['Média por lançamento', e.quantidade ? reais(Math.round(e.total / e.quantidade)) : '-', 'no mês'],
  ]
  const lq = (W - 3 * 4) / 4
  quadros.forEach(([rotulo, valor, sub], i) => {
    const x = M + i * (lq + 4)
    preencher(i === 0 ? COR.roxoClaro : COR.caixa)
    doc.roundedRect(x, y, lq, 22, 2, 2, 'F')
    texto(rotulo, x + 4, y + 6, { tam: 7.5, c: i === 0 ? COR.roxo : COR.suave })
    texto(cortar(valor, lq - 8, 12.5, true), x + 4, y + 13.5, { tam: 12.5, negrito: true, c: i === 0 ? COR.roxo : COR.texto })
    texto(cortar(sub, lq - 8, 7.5), x + 4, y + 18.5, { tam: 7.5, c: COR.suave })
  })
  y += 32

  // Cabeçalho de tabela: faixa roxa clara com os nomes das colunas.
  const cab = (colunas: { t: string; x: number; alinhar?: 'right' }[]) => {
    preencher(COR.roxoClaro)
    doc.rect(M, y, W, 7, 'F')
    for (const c of colunas) texto(c.t, c.x, y + 4.7, { tam: 7.5, negrito: true, c: COR.roxo, alinhar: c.alinhar })
    y += 7
  }

  // ---------- Resumo por categoria ----------
  texto('Resumo por categoria', M, y, { tam: 11, negrito: true })
  y += 4
  const xc = { cat: M + 3, barra: M + 70, pct: L - M - 34, valor: L - M - 3 }
  cab([
    { t: 'Categoria', x: xc.cat },
    { t: 'Participação', x: xc.barra },
    { t: '%', x: xc.pct, alinhar: 'right' },
    { t: 'Valor', x: xc.valor, alinhar: 'right' },
  ])
  const lBarra = xc.pct - 12 - xc.barra
  e.porCategoria.forEach((c, i) => {
    if (i % 2 === 1) {
      preencher(COR.zebra)
      doc.rect(M, y, W, 6.5, 'F')
    }
    texto(cortar(c.categoria, xc.barra - xc.cat - 4, 8.5), xc.cat, y + 4.4, { tam: 8.5 })
    preencher(COR.linha)
    doc.rect(xc.barra, y + 2.4, lBarra, 1.8, 'F')
    preencher(COR.roxo)
    doc.rect(xc.barra, y + 2.4, Math.max(0.8, (c.total / (e.porCategoria[0].total || 1)) * lBarra), 1.8, 'F')
    texto(`${c.percentual}%`, xc.pct, y + 4.4, { tam: 8.5, c: COR.suave, alinhar: 'right' })
    texto(reais(c.total), xc.valor, y + 4.4, { tam: 8.5, negrito: true, alinhar: 'right' })
    y += 6.5
  })
  if (!e.porCategoria.length) {
    texto('Nenhum gasto neste mês.', xc.cat, y + 4.4, { tam: 8.5, c: COR.suave })
    y += 6.5
  }
  traco(COR.linha)
  doc.line(M, y, L - M, y)
  y += 11

  // ---------- Lançamentos ----------
  const xl = { data: M + 3, desc: M + 24, cat: M + 80, forma: M + 112, valor: L - M - 3 }
  const cabecalhoLancamentos = (continua: boolean) => {
    texto(continua ? 'Lançamentos (continuação)' : 'Lançamentos', M, y, { tam: 11, negrito: true })
    y += 4
    cab([
      { t: 'Data', x: xl.data },
      { t: 'Descrição', x: xl.desc },
      { t: 'Categoria', x: xl.cat },
      { t: e.aba === 'nubank' ? 'Forma' : 'Carteira', x: xl.forma },
      { t: 'Valor (R$)', x: xl.valor, alinhar: 'right' },
    ])
  }
  const novaPagina = () => {
    doc.addPage()
    preencher(COR.roxo)
    doc.rect(0, 0, L, 4, 'F')
    y = 16
    cabecalhoLancamentos(true)
  }
  if (y > A - 50) novaPagina()
  else cabecalhoLancamentos(false)

  if (!e.linhas.length) {
    texto('Nenhum lançamento neste mês.', xl.data, y + 5, { tam: 8.5, c: COR.suave })
    y += 7
  }
  // Espaço que o total precisa no fim da página (com a linha do "à parte", quando tem).
  const espacoTotal = e.foraDoTotal > 0 ? 30 : 24
  e.linhas.forEach((l, i) => {
    // A última linha só vai para a página seguinte se não couber junto com o total.
    const ultima = i === e.linhas.length - 1
    if (y > A - (ultima ? espacoTotal + 7 : 24)) novaPagina()
    if (i % 2 === 1) {
      preencher(COR.zebra)
      doc.rect(M, y, W, 6.5, 'F')
    }
    // Pago com dinheiro à parte: em âmbar. Outros gastos à parte: em cinza. Os dois ficam fora do total.
    const cor = l.dinheiroAParte ? COR.ambar : l.foraDoTotal ? COR.suave : COR.texto
    const marca = l.dinheiroAParte ? ' (dinheiro à parte)' : l.foraDoTotal ? ' (à parte)' : ''
    texto(dataBr(l.data), xl.data, y + 4.4, { tam: 8.5, c: COR.suave })
    texto(cortar(l.descricao + marca, xl.cat - xl.desc - 4, 8.5), xl.desc, y + 4.4, { tam: 8.5, c: cor })
    texto(cortar(l.categoria, xl.forma - xl.cat - 4, 8.5), xl.cat, y + 4.4, { tam: 8.5, c: COR.suave })
    texto(cortar(l.detalhe, xl.valor - xl.forma - 22, 8.5), xl.forma, y + 4.4, { tam: 8.5, c: COR.suave })
    texto(`-${reais(l.valor).replace('R$ ', '')}`, xl.valor, y + 4.4, { tam: 8.5, negrito: true, c: cor, alinhar: 'right' })
    y += 6.5
  })

  // Total no fim da tabela.
  if (y > A - espacoTotal) novaPagina()
  traco(COR.roxo, 0.4)
  doc.line(M, y, L - M, y)
  texto('Total do mês', xl.data, y + 6, { tam: 9.5, negrito: true })
  texto(reais(e.total), xl.valor, y + 6, { tam: 9.5, negrito: true, alinhar: 'right' })
  if (e.foraDoTotal > 0) {
    texto('À parte (fora do total)', xl.data, y + 12, { tam: 8, c: COR.suave })
    texto(reais(e.foraDoTotal), xl.valor, y + 12, { tam: 8, c: COR.suave, alinhar: 'right' })
  }

  // ---------- Rodapé ----------
  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p)
    traco(COR.linha)
    doc.line(M, A - 14, L - M, A - 14)
    texto(`Minha rotina · Extrato ${cartao} · ${periodo}`, M, A - 9, { tam: 7, c: COR.suave })
    texto(`Página ${p} de ${paginas}`, L - M, A - 9, { tam: 7, c: COR.suave, alinhar: 'right' })
  }

  return doc.output('blob')
}
