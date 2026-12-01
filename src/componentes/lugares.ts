// Lugares conhecidos pelo nome do gasto: logo (public/lugares), desenho ou quadradinho com a sigla.

export const LUGARES: { regra: RegExp; sigla: string; fundo: string; cor?: string; imagem?: string; desenho?: 'nuvem' }[] = [
  { regra: /\buber\b/, sigla: 'Uber', fundo: '#000', cor: '#fff' },
  { regra: /\b99\b/, sigla: '99', fundo: '#ffd400', cor: '#111' },
  { regra: /\bifood\b/, sigla: 'iF', fundo: '#ea1d2c' },
  { regra: /\bspotify\b/, sigla: 'S', fundo: '#1ed760', cor: '#111', imagem: '/lugares/spotify.png' },
  { regra: /\bnetflix\b/, sigla: 'N', fundo: '#e50914' },
  { regra: /\byoutube\b/, sigla: 'Y', fundo: '#ff0033' },
  { regra: /\bicloud\b/, sigla: '', fundo: '#fff', desenho: 'nuvem' },
  { regra: /\bapple\b/, sigla: '', fundo: '#2b8cff' },
  { regra: /\bamazon\b/, sigla: 'a', fundo: '#ff9900', cor: '#111' },
  { regra: /\bmercado livre\b/, sigla: 'ML', fundo: '#ffe600', cor: '#2d3277' },
  { regra: /\bshopee\b/, sigla: 'S', fundo: '#ee4d2d' },
  { regra: /\bporto\b/, sigla: 'P', fundo: '#0057b8', imagem: '/lugares/porto.png' },
  { regra: /\bmango\b/, sigla: 'M', fundo: '#f39200', imagem: '/lugares/mango.png' },
  { regra: /\bgta\b|grand theft auto/, sigla: 'GTA', fundo: '#7b2d8f', imagem: '/lugares/gta.png' },
  { regra: /\bgasolina\b|\bposto br\b|\bpetrobras\b/, sigla: 'BR', fundo: '#00904c', imagem: '/lugares/br.png' },
  { regra: /\bclaude\b/, sigla: 'C', fundo: '#d97757', imagem: '/lugares/claude.png' },
  { regra: /\bsteam\b|\bpsn\b|\bplaystation\b/, sigla: '▶', fundo: '#1b2838' },
  { regra: /\bmc ?donalds\b/, sigla: 'M', fundo: '#da291c', cor: '#ffc72c' },
  { regra: /\bburger king\b|\bbk\b/, sigla: 'BK', fundo: '#d62300', cor: '#f5ebdc' },
]

function semAcento(texto: string) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** O lugar conhecido pelo nome do gasto (logo, sigla ou desenho), se houver. */
export function lugarDoGasto(descricao: string) {
  return LUGARES.find((l) => l.regra.test(semAcento(descricao)))
}
