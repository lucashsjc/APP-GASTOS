import { useState } from 'react'
import type { Aba } from '../data/types'
import { useEstado } from '../estado'
import { baixarArquivo, TIPO_XLSX } from '../lib/baixar'
import { nomeDoMes } from '../lib/datas'
import { extratoDoMes, extratoEmXlsx } from '../lib/extratoMes'
import { gerarXlsx } from '../lib/xlsx'
import { Folha } from './Folha'

const IconeBaixar = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
  </svg>
)

/** Botão de baixar o extrato do mês: abre a escolha entre PDF (no visual do app) e Excel. */
export function BotaoBaixarExtrato({ aba }: { aba: Aba }) {
  const { dados, hoje, mes, avisar } = useEstado()
  const [aberto, setAberto] = useState(false)
  const [gerando, setGerando] = useState<'pdf' | 'excel' | null>(null)
  const cartao = aba === 'nubank' ? 'Nubank' : 'Caju'
  const nomeArquivo = `extrato-${aba}-${mes}`
  const extrato = () => extratoDoMes(dados, aba, mes, hoje)

  const pdf = async () => {
    setGerando('pdf')
    try {
      const [{ gerarPdfExtrato }, { iconesDosGastos }] = await Promise.all([import('../lib/extratoPdf'), import('./iconesPdf')])
      const e = extrato()
      const [a, m, d] = hoje.split('-')
      const icones = await iconesDosGastos(e.linhas)
      baixarArquivo(await gerarPdfExtrato(e, { usuario: 'Lucas', geradoEm: `${d}/${m}/${a}`, icones }), `${nomeArquivo}.pdf`)
      avisar('PDF do extrato baixado.')
      setAberto(false)
    } catch {
      avisar('Não deu para gerar o PDF. Tente de novo.')
    } finally {
      setGerando(null)
    }
  }

  const excel = () => {
    setGerando('excel')
    baixarArquivo(gerarXlsx(extratoEmXlsx(extrato(), nomeDoMes(mes))), `${nomeArquivo}.xlsx`, TIPO_XLSX)
    avisar('Planilha do extrato baixada.')
    setGerando(null)
    setAberto(false)
  }

  return (
    <>
      <button type="button" className="botao-icone botao-baixar" onClick={() => setAberto(true)} aria-label="Baixar extrato">
        <IconeBaixar />
      </button>
      {aberto && (
        <Folha titulo={`Baixar extrato de ${nomeDoMes(mes)}`} aoFechar={() => setAberto(false)}>
          <p className="nota">Todos os gastos do {cartao} em {nomeDoMes(mes)}, com o total e o resumo por categoria.</p>
          <div className="baixar-opcoes">
            <button type="button" className="baixar-opcao" onClick={pdf} disabled={gerando !== null}>
              <span className="baixar-selo pdf">PDF</span>
              <span>
                <strong>{gerando === 'pdf' ? 'Gerando…' : 'PDF do extrato'}</strong>
                <small>No visual do app, pronto para ver, imprimir ou mandar.</small>
              </span>
            </button>
            <button type="button" className="baixar-opcao" onClick={excel} disabled={gerando !== null}>
              <span className="baixar-selo excel">XLS</span>
              <span>
                <strong>Planilha do Excel</strong>
                <small>Uma linha por gasto e uma aba com o resumo, para filtrar e somar.</small>
              </span>
            </button>
          </div>
        </Folha>
      )}
    </>
  )
}
