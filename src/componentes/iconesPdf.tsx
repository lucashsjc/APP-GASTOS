// Os ícones dos gastos (logo do lugar, sigla ou ícone da categoria) como imagens PNG, para o PDF do
// extrato. Desenhados num canvas do navegador a partir dos mesmos componentes do app.

import { renderToStaticMarkup } from 'react-dom/server'
import { IconeCategoria } from './icones'
import { Nuvem } from './IconeGasto'
import { lugarDoGasto } from './lugares'

const T = 96
const FUNDO = '#1f1f23'

function carregar(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, erro) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = erro
    img.src = src
  })
}

const svgParaUrl = (svg: string) =>
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))

/** PNG redondo (96×96) com o ícone do gasto, no visual da lista do app. */
export async function iconePng(descricao: string, categoria: string): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = T
  canvas.height = T
  const ctx = canvas.getContext('2d')!
  const lugar = lugarDoGasto(descricao)
  const comFundoProprio = lugar && !lugar.imagem && !lugar.desenho

  ctx.beginPath()
  ctx.arc(T / 2, T / 2, T / 2, 0, Math.PI * 2)
  ctx.fillStyle = comFundoProprio ? lugar.fundo : FUNDO
  ctx.fill()

  try {
    if (lugar?.imagem) {
      const img = await carregar(lugar.imagem)
      const t = 60
      ctx.save()
      ctx.beginPath()
      // O Spotify é redondo; os outros logos ficam com os cantos arredondados.
      if (lugar.imagem.endsWith('spotify.png')) ctx.arc(T / 2, T / 2, t / 2, 0, Math.PI * 2)
      else ctx.roundRect((T - t) / 2, (T - t) / 2, t, t, 12)
      ctx.clip()
      ctx.drawImage(img, (T - t) / 2, (T - t) / 2, t, t)
      ctx.restore()
    } else if (lugar?.desenho === 'nuvem') {
      const img = await carregar(svgParaUrl(renderToStaticMarkup(<Nuvem />)))
      ctx.drawImage(img, (T - 62) / 2, (T - 41) / 2, 62, 41)
    } else if (lugar?.sigla) {
      ctx.fillStyle = lugar.cor ?? '#ffffff'
      ctx.font = `800 ${lugar.sigla.length > 2 ? 24 : 36}px -apple-system, "Segoe UI", Roboto, Arial, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(lugar.sigla, T / 2, T / 2 + 2)
    } else {
      const svg = renderToStaticMarkup(<IconeCategoria nome={categoria} tamanho={44} />).replace(/currentColor/g, '#f5f5f7')
      const img = await carregar(svgParaUrl(svg))
      ctx.drawImage(img, (T - 44) / 2, (T - 44) / 2, 44, 44)
    }
  } catch {
    // Sem o desenho, fica só o círculo.
  }
  return canvas.toDataURL('image/png')
}

/** Os ícones de todos os gastos da lista, sem repetir o mesmo desenho. */
export async function iconesDosGastos(itens: { descricao: string; categoria: string }[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>()
  for (const i of itens) {
    const chave = `${i.descricao}|${i.categoria}`
    if (!mapa.has(chave)) mapa.set(chave, await iconePng(i.descricao, i.categoria))
  }
  return mapa
}
