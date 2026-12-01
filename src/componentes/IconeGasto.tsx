import { IconeCategoria } from './icones'
import { lugarDoGasto } from './lugares'

/**
 * Ícone de cada gasto, como nos apps de banco: para lugares conhecidos, o logo que o Lucas mandou
 * (public/lugares) ou um quadradinho com a cor e a inicial do lugar; para o resto, o ícone da categoria.
 */
export function IconeGasto({ descricao, categoria, icone }: { descricao: string; categoria: string; icone?: string }) {
  const lugar = icone ? undefined : lugarDoGasto(descricao)
  if (lugar?.desenho === 'nuvem') {
    return (
      <span className="linha-icone icone-lugar com-imagem" aria-hidden="true">
        <Nuvem />
      </span>
    )
  }
  if (lugar?.imagem) {
    return (
      <span className="linha-icone icone-lugar com-imagem" aria-hidden="true">
        <img src={lugar.imagem} alt="" width={26} height={26} draggable={false} />
      </span>
    )
  }
  if (lugar) {
    return (
      <span
        className={`linha-icone icone-lugar${lugar.sigla.length > 2 ? ' sigla-longa' : ''}`}
        style={{ background: lugar.fundo, color: lugar.cor ?? '#fff' }}
        aria-hidden="true"
      >
        {lugar.sigla || <IconeCategoria nome={categoria} />}
      </span>
    )
  }
  return (
    <span className="linha-icone" aria-hidden="true">
      <IconeCategoria nome={icone ?? categoria} />
    </span>
  )
}

/** Nuvem azul em degradê (para o iCloud). */
export function Nuvem() {
  return (
    <svg width="28" height="20" viewBox="0 0 64 42" aria-hidden="true">
      <defs>
        <linearGradient id="nuvem-degrade" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#93dbf7" />
          <stop offset="0.55" stopColor="#64a9f5" />
          <stop offset="1" stopColor="#3f82f5" />
        </linearGradient>
      </defs>
      <path
        d="M14 41a13 13 0 0 1-5.6-24.8A10 10 0 0 1 22 9.2 17.5 17.5 0 0 1 54 17a12.4 12.4 0 0 1-1.3 24.6Z"
        fill="url(#nuvem-degrade)"
      />
    </svg>
  )
}
