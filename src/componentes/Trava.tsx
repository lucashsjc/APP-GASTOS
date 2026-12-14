import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BLOQUEIA_DEPOIS_MS, credencialSalva } from '../lib/trava'
import { Abertura, EVENTO_DESBLOQUEIO } from './Abertura'

/**
 * Com a trava do Face ID ligada, nada do app aparece até a abertura confirmar o rosto. Depois de 5
 * minutos em segundo plano, a abertura volta e pede o Face ID de novo.
 */
export function Trava({ children }: { children: ReactNode }) {
  const [travado, setTravado] = useState(() => credencialSalva() !== null)
  // A primeira abertura vem do main.tsx; as seguintes (ao voltar depois de 5 minutos) vêm daqui.
  const [reaberturas, setReaberturas] = useState(0)
  const saiuEm = useRef<number | null>(null)

  useEffect(() => {
    const liberar = () => setTravado(false)
    window.addEventListener(EVENTO_DESBLOQUEIO, liberar)
    return () => window.removeEventListener(EVENTO_DESBLOQUEIO, liberar)
  }, [])

  useEffect(() => {
    const mudou = () => {
      if (!credencialSalva()) return
      if (document.visibilityState === 'hidden') saiuEm.current = Date.now()
      else if (saiuEm.current && Date.now() - saiuEm.current > BLOQUEIA_DEPOIS_MS) {
        setTravado(true)
        setReaberturas((n) => n + 1)
      }
    }
    document.addEventListener('visibilitychange', mudou)
    return () => document.removeEventListener('visibilitychange', mudou)
  }, [])

  if (!travado) return <>{children}</>
  return reaberturas > 0 ? <Abertura key={reaberturas} /> : null
}
