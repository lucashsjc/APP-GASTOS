// PDF do extrato do mês, nas cores do app: fundo preto com o brilho vinho no topo, cards grafite e o
// vermelho de destaque. Feito no próprio navegador com a biblioteca jsPDF, carregada só quando o
// botão é tocado.

import type { jsPDF as JsPDF } from 'jspdf'
import type { ExtratoMes } from './extratoMes'
import { formatarReais } from './dinheiro'

type Cor = readonly [number, number, number]

const COR = {
  fundo: [10, 10, 11],
  card: [20, 20, 22],
  borda: [38, 38, 42],
  vinho: [122, 22, 40],
  vermelho: [236, 58, 82],
  amarelo: [255, 194, 71],
  verde: [63, 208, 122],
  branco: [245, 245, 247],
  suave: [146, 146, 156],
  apagado: [92, 92, 100],
} satisfies Record<string, Cor>

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** A fonte padrão do PDF não tem o sinal de menos tipográfico nem alguns espaços: troca por equivalentes. */
const limpar = (t: string) => t.replace(/\u2212/g, '-').replace(/[\u00a0\u202f]/g, ' ')
const reais = (c: number) => limpar(formatarReais(c))

/** Como no Extrato do app: "3 de novembro de 2026 · terça". */
function tituloDoDia(data: string): string {
  const [a, m, d] = data.split('-').map(Number)
  return `${d} de ${MESES[m - 1]} de ${a} · ${SEMANA[new Date(a, m - 1, d).getDay()]}`
}

export async function gerarPdfExtrato(
  e: ExtratoMes,
  opcoes: {
    usuario: string
    geradoEm: string
    /** Ícone de cada gasto (PNG em data URL), pela chave "descrição|categoria". */
    icones?: Map<string, string>
  },
): Promise<Blob> {
  const { jsPDF, GState } = await import('jspdf')
  const doc: JsPDF = new jsPDF({ unit: 'mm', format: 'a4' })
  const L = 210
  const A = 297
  const M = 18
  const cartao = e.aba === 'nubank' ? 'Nubank' : 'Caju'
  const [ano, mesNum] = e.mes.split('-').map(Number)
  const nomeMes = MESES[mesNum - 1]

  const preencher = (c: Cor) => doc.setFillColor(c[0], c[1], c[2])
  const texto = (t: string, x: number, y: number, o?: { tam?: number; negrito?: boolean; c?: Cor; alinhar?: 'right' | 'center' }) => {
    doc.setFont('helvetica', o?.negrito ? 'bold' : 'normal')
    doc.setFontSize(o?.tam ?? 10)
    const c = o?.c ?? COR.branco
    doc.setTextColor(c[0], c[1], c[2])
    doc.text(limpar(t), x, y, o?.alinhar ? { align: o.alinhar } : undefined)
  }
  const largura = (t: string, tam: number, negrito = false) => {
    doc.setFont('helvetica', negrito ? 'bold' : 'normal')
    doc.setFontSize(tam)
    return doc.getTextWidth(limpar(t))
  }
  const cortar = (t: string, max: number, tam: number, negrito = false) => {
    let s = limpar(t)
    if (largura(s, tam, negrito) <= max) return s
    while (s.length > 1 && largura(s + '…', tam, negrito) > max) s = s.slice(0, -1)
    return s + '…'
  }

  /** Fundo preto da página; na primeira, o brilho vinho do app (círculos sobrepostos e transparentes). */
  const fundo = (comBrilho: boolean) => {
    preencher(COR.fundo)
    doc.rect(0, 0, L, A, 'F')
    if (!comBrilho) return
    preencher(COR.vinho)
    for (let i = 0; i < 28; i++) {
      doc.setGState(new GState({ opacity: 0.04 }))
      doc.ellipse(L / 2, -10, 150 - i * 4.6, 95 - i * 3.2, 'F')
    }
    doc.setGState(new GState({ opacity: 1 }))
  }

  // ---------- Topo ----------
  fundo(true)
  preencher(COR.vermelho)
  doc.roundedRect(M, 16, 5.5, 5.5, 1.5, 1.5, 'F')
  preencher(COR.branco)
  doc.roundedRect(M + 2.5, 18.5, 5.5, 5.5, 1.5, 1.5, 'F')
  texto('MINHA ROTINA', M + 11, 19.6, { tam: 7.5, negrito: true, c: COR.vermelho })
  texto(opcoes.usuario.toUpperCase(), M + 11, 23.6, { tam: 7, c: COR.suave })
  texto(`${nomeMes.charAt(0).toUpperCase()}${nomeMes.slice(1)} ${ano}`, L - M, 22, { tam: 9, negrito: true, c: COR.suave, alinhar: 'right' })

  // Total no centro, com os centavos apagados, como o "livre para gastar" do app.
  texto(`Extrato · ${cartao}`, L / 2, 46, { tam: 10, c: COR.suave, alinhar: 'center' })
  const [inteiro, centavos] = reais(e.total).replace('R$', '').trim().split(',')
  const wRs = largura('R$', 13, true)
  const wInt = largura(inteiro, 34, true)
  const wCent = largura(`,${centavos}`, 34, true)
  let x = L / 2 - (wRs + 1.5 + wInt + wCent) / 2
  texto('R$', x, 62, { tam: 13, negrito: true, c: COR.apagado })
  x += wRs + 1.5
  texto(inteiro, x, 62, { tam: 34, negrito: true })
  texto(`,${centavos}`, x + wInt, 62, { tam: 34, negrito: true, c: COR.apagado })
  const dias = new Set(e.linhas.filter((l) => !l.foraDoTotal).map((l) => l.data)).size
  texto(`${e.quantidade} ${e.quantidade === 1 ? 'gasto' : 'gastos'} em ${dias} ${dias === 1 ? 'dia' : 'dias'}`, L / 2, 70, {
    tam: 9,
    c: COR.suave,
    alinhar: 'center',
  })

  // ---------- Por categoria: card grafite com barras finas ----------
  let y = 84
  const cats = e.porCategoria.slice(0, 5)
  if (cats.length) {
    const alturaCard = 14 + cats.length * 9
    preencher(COR.card)
    doc.roundedRect(M, y, L - 2 * M, alturaCard, 4, 4, 'F')
    texto('Por categoria', M + 7, y + 9, { tam: 10, negrito: true })
    let yc = y + 17
    const xBarra = M + 50
    const lBarra = L - 2 * M - 50 - 42
    for (const c of cats) {
      texto(cortar(c.categoria, 40, 9), M + 7, yc + 1.2, { tam: 9, c: COR.suave })
      preencher(COR.borda)
      doc.roundedRect(xBarra, yc - 0.8, lBarra, 1.6, 0.8, 0.8, 'F')
      preencher(COR.vermelho)
      doc.roundedRect(xBarra, yc - 0.8, Math.max(1.6, (c.total / cats[0].total) * lBarra), 1.6, 0.8, 0.8, 'F')
      texto(reais(c.total), L - M - 7, yc + 1.2, { tam: 9, negrito: true, alinhar: 'right' })
      yc += 9
    }
    y += alturaCard + 12
  }

  // ---------- Gastos, por dia ----------
  const novaPagina = () => {
    doc.addPage()
    fundo(false)
    y = 22
  }
  texto('Gastos', M, y, { tam: 12, negrito: true })
  y += 8
  if (!e.linhas.length) texto('Nenhum gasto neste mês.', M, y + 4, { tam: 10, c: COR.suave })

  // Lista igual à do Extrato do app: o dia em cinza e, em cada gasto, o ícone redondo, o nome, a linha
  // de detalhe e o valor (no Nubank, com "Pago" ou "Não pago" embaixo).
  const ICONE = 9.5
  const xTexto = M + ICONE + 4
  let dia = ''
  for (const l of e.linhas) {
    if (l.data !== dia) {
      // O título do dia não fica sozinho no fim da página: precisa caber com pelo menos um gasto.
      if (y > A - 44) novaPagina()
      dia = l.data
      y += 5
      texto(tituloDoDia(l.data), M, y, { tam: 9, negrito: true, c: COR.suave })
      y += 3
    }
    if (y > A - 32) novaPagina()
    // Pago com dinheiro à parte: em amarelo. Outros gastos à parte: em cinza.
    const cor = l.dinheiroAParte ? COR.amarelo : l.foraDoTotal ? COR.suave : COR.branco
    const sub = [l.categoria, l.detalhe, l.hora, l.dinheiroAParte ? 'dinheiro à parte' : l.foraDoTotal ? 'à parte' : '']
      .filter(Boolean)
      .join(' · ')
    const icone = opcoes.icones?.get(`${l.descricao}|${l.categoria}`)
    if (icone) doc.addImage(icone, 'PNG', M, y + 1.5, ICONE, ICONE, `icone-${l.descricao}|${l.categoria}`, 'FAST')
    else {
      preencher(COR.card)
      doc.circle(M + ICONE / 2, y + 1.5 + ICONE / 2, ICONE / 2, 'F')
    }
    texto(cortar(l.descricao, L - M - 42 - xTexto, 10, true), xTexto, y + 5.6, { tam: 10, negrito: true, c: cor })
    texto(cortar(sub, L - M - 42 - xTexto, 8), xTexto, y + 10, { tam: 8, c: l.dinheiroAParte ? COR.amarelo : COR.suave })
    texto(`-${reais(l.valor)}`, L - M, y + 5.6, { tam: 10, negrito: true, c: cor, alinhar: 'right' })
    if (e.aba === 'nubank') texto(l.pago ? 'Pago' : 'Não pago', L - M, y + 10, { tam: 7.5, c: l.pago ? COR.verde : COR.suave, alinhar: 'right' })
    y += 13.5
    doc.setDrawColor(COR.borda[0], COR.borda[1], COR.borda[2])
    doc.setLineWidth(0.15)
    doc.line(xTexto, y - 1, L - M, y - 1)
  }

  // Total no fim da lista.
  if (e.linhas.length) {
    if (y > A - 34) novaPagina()
    y += 4
    preencher(COR.card)
    doc.roundedRect(M, y, L - 2 * M, e.foraDoTotal > 0 ? 18 : 13, 4, 4, 'F')
    texto(`Total de ${nomeMes}`, M + 7, y + 8.4, { tam: 10, negrito: true })
    texto(reais(e.total), L - M - 7, y + 8.4, { tam: 11, negrito: true, c: COR.vermelho, alinhar: 'right' })
    if (e.foraDoTotal > 0) texto(`À parte, fora do total: ${reais(e.foraDoTotal)}`, M + 7, y + 14, { tam: 8, c: COR.suave })
  }

  // ---------- Rodapé ----------
  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p)
    texto(`Gerado em ${opcoes.geradoEm} · Minha rotina`, M, A - 10, { tam: 7, c: COR.apagado })
    texto(`${p}/${paginas}`, L - M, A - 10, { tam: 7, c: COR.apagado, alinhar: 'right' })
  }

  return doc.output('blob')
}
