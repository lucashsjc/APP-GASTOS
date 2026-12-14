import { useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../data/supabaseRepo'
import { BLOQUEIA_DEPOIS_MS, credencialSalva, desligarTrava, pedirBiometria } from '../lib/trava'

/**
 * Com a trava ligada, o app só aparece depois do Face ID: ao abrir e ao voltar depois de 5 minutos em
 * segundo plano. Sem conseguir, dá para sair e entrar de novo com o login (isso desliga a trava).
 */
export function Trava({ children }: { children: ReactNode }) {
  const [travado, setTravado] = useState(() => credencialSalva() !== null)
  const [pedindo, setPedindo] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const saiuEm = useRef<number | null>(null)

  const desbloquear = async () => {
    setPedindo(true)
    setFalhou(false)
    const ok = await pedirBiometria()
    setPedindo(false)
    if (ok) setTravado(false)
    else setFalhou(true)
  }

  // Volta a travar quando o app fica mais de 5 minutos em segundo plano.
  useEffect(() => {
    const mudou = () => {
      if (!credencialSalva()) return
      if (document.visibilityState === 'hidden') saiuEm.current = Date.now()
      else if (saiuEm.current && Date.now() - saiuEm.current > BLOQUEIA_DEPOIS_MS) setTravado(true)
    }
    document.addEventListener('visibilitychange', mudou)
    return () => document.removeEventListener('visibilitychange', mudou)
  }, [])

  if (!travado) return <>{children}</>

  const usarLogin = async () => {
    desligarTrava()
    if (supabase) await supabase.auth.signOut()
    setTravado(false)
  }

  return (
    <div className="trava">
      <div className="trava-marca" aria-hidden="true">
        <span />
        <span />
      </div>
      <h1>Minha rotina</h1>
      <p>{falhou ? 'Não deu certo. Tente de novo.' : 'Use o Face ID para abrir o app.'}</p>
      <button type="button" className="botao-principal" onClick={desbloquear} disabled={pedindo}>
        {pedindo ? 'Esperando o Face ID…' : 'Desbloquear com Face ID'}
      </button>
      <button type="button" className="botao-texto trava-login" onClick={usarLogin}>
        Entrar com e-mail e senha
      </button>
    </div>
  )
}
