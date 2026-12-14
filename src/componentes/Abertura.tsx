import { useEffect, useState } from 'react'
import { supabase } from '../data/supabaseRepo'
import { credencialSalva, desligarTrava, pedirBiometria } from '../lib/trava'

/** O logo LK: letras prateadas e inclinadas, com a linha de velocidade verde-água por dentro do L. */
export function LogoLK({ largura = 220 }: { largura?: number }) {
  return (
    <svg className="logo-lk" viewBox="-10 -10 330 120" width={largura} role="img" aria-label="LK">
      <defs>
        <linearGradient id="lk-prata" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#f1f5f6" />
          <stop offset="1" stopColor="#9aa5aa" />
        </linearGradient>
      </defs>
      <g fill="url(#lk-prata)" transform="translate(58 0) skewX(-32)">
        <path d="M0 0 H26 V58 Q26 72 40 72 H124 V100 H34 Q0 100 0 66 Z" />
        <path d="M34 0 H42 V52 Q42 62 52 62 H124 V68 H50 Q34 68 34 52 Z" fill="#9b4ef0" />
        <path d="M138 0 H164 V100 H138 Z" />
        <path d="M164 52 L216 0 H252 L182 70 H164 Z" />
        <path d="M186 52 L252 100 H214 L166 66 Z" />
      </g>
    </svg>
  )
}

/** Avisa a trava (componente Trava) que o Face ID foi confirmado. */
export const EVENTO_DESBLOQUEIO = 'app-desbloqueado'

/**
 * Tela de abertura: o logo entra como numa largada e fica esperando um toque para abrir o app (que já vai
 * carregando por trás). Aparece uma vez a cada vez que o app é aberto. Com a trava do Face ID ligada, o
 * toque já pede o Face ID e só abre o app se ele confirmar.
 */
export function Abertura() {
  const [fase, setFase] = useState<'esperando' | 'saindo' | 'fim'>('esperando')
  const [pedindo, setPedindo] = useState(false)
  const [falhou, setFalhou] = useState(false)

  useEffect(() => {
    if (fase !== 'saindo') return
    const fim = window.setTimeout(() => setFase('fim'), 450)
    return () => window.clearTimeout(fim)
  }, [fase])

  const abrir = async () => {
    if (pedindo || fase !== 'esperando') return
    if (credencialSalva()) {
      setPedindo(true)
      setFalhou(false)
      const ok = await pedirBiometria()
      setPedindo(false)
      if (!ok) return setFalhou(true)
      window.dispatchEvent(new Event(EVENTO_DESBLOQUEIO))
    }
    setFase('saindo')
  }

  useEffect(() => {
    if (fase !== 'esperando') return
    const tecla = (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && abrir()
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  })

  // Saída de emergência: sem o Face ID, sai da conta e desliga a trava (o login pede a senha).
  const usarLogin = async () => {
    desligarTrava()
    if (supabase) await supabase.auth.signOut()
    window.dispatchEvent(new Event(EVENTO_DESBLOQUEIO))
    setFase('fim')
  }

  if (fase === 'fim') return null
  return (
    <>
      <button
        type="button"
        className={`abertura${fase === 'saindo' ? ' saindo' : ''}`}
        onClick={abrir}
        aria-label="Toque para começar"
        autoFocus
      >
        <span className="abertura-logo">
          <LogoLK largura={240} />
          <span className="abertura-rastro" />
        </span>
        <span className="abertura-toque">
          {pedindo ? 'Procurando seu rosto…' : falhou ? 'Toque para tentar de novo' : 'Toque para começar'}
        </span>
      </button>
      {falhou && fase === 'esperando' && (
        <button type="button" className="abertura-login" onClick={usarLogin}>
          Entrar com e-mail e senha
        </button>
      )}
    </>
  )
}
