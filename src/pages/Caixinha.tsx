import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Folha } from '../componentes/Folha'
import { IconeAnterior, IconeCaixinha, IconeProximo } from '../componentes/icones'
import { ItemDeslizavel } from '../componentes/ItemDeslizavel'
import { Valor } from '../componentes/Valor'
import { repo } from '../data/repo'
import type { Guardado } from '../data/types'
import { useEstado } from '../estado'
import { resumoCaixinha } from '../lib/caixinha'
import { dataCurta, mesDe, tituloDoMes } from '../lib/datas'
import { formatarReais, lerReais } from '../lib/dinheiro'

/** De onde costuma vir o dinheiro (sugestões para a descrição do depósito). */
const ORIGENS = ['Sobra do mês', 'Salário', 'Presente', 'Venda', 'Pix recebido']

/**
 * A caixinha: dinheiro guardado à parte. Cada depósito tem a descrição de onde veio; cada retirada, para
 * onde foi. Não mexe no livre para gastar do mês.
 */
export default function Caixinha() {
  const { dados, hoje, executar } = useEstado()
  const navegar = useNavigate()
  const [folha, setFolha] = useState<'guardar' | 'retirar' | null>(null)
  const r = resumoCaixinha(dados)
  const atual = mesDe(hoje)

  return (
    <div className="pagina pagina-cofrinho">
      <header className="topo">
        <div className="topo-linha">
          <button type="button" className="voltar" onClick={() => navegar(-1)}>
            <IconeAnterior tamanho={18} /> Voltar
          </button>
        </div>
        <h1>Caixinha</h1>
      </header>

      <section className="card-principal card-nubank cofrinho-total">
        <div className="card-principal-topo">
          <span className="cofrinho-selo" aria-hidden="true">
            <IconeCaixinha tamanho={22} />
          </span>
          <span>Na caixinha</span>
        </div>
        <Valor centavos={r.total} />
        <p className="cofrinho-nota">Fica à parte: depositar aqui não tira do que sobrou no mês.</p>
        <div className="cofrinho-botoes">
          <button type="button" className="botao-principal botao-nubank" onClick={() => setFolha('guardar')}>
            Depositar
          </button>
          <button type="button" className="botao-secundario" onClick={() => setFolha('retirar')} disabled={r.total <= 0}>
            Retirar
          </button>
        </div>
      </section>

      <Link to="/compras-futuras" className="card link-fixos">
        <span>
          <strong>Compras futuras</strong>
          <small>A lista do que você quer comprar, e se já dá com o livre ou com a caixinha.</small>
        </span>
        <IconeProximo tamanho={18} />
      </Link>

      {r.historico.length === 0 ? (
        <p className="vazio">Nenhum depósito ainda. Toque em Depositar e escreva de onde veio o dinheiro.</p>
      ) : (
        <section className="secao">
          <h2>Movimentos</h2>
          {r.historico.map((h) => (
            <div key={h.mes} className="cofrinho-mes">
              <h3>
                {tituloDoMes(h.mes, atual)}
                <span className={h.liquido >= 0 ? 'positivo' : 'negativo-texto'}>
                  {h.liquido >= 0 ? '+' : '−'}
                  {formatarReais(Math.abs(h.liquido))}
                </span>
              </h3>
              <ul className="lista">
                {h.movimentos.map((g) => (
                  <li key={g.id}>
                    <ItemDeslizavel
                      pergunta={`Apagar ${g.tipo === 'guardar' ? 'o depósito' : 'a retirada'} de ${formatarReais(g.valor_centavos)}?`}
                      aoApagar={() => executar(() => repo.excluirGuardado(g.id))}
                    >
                      <LinhaMovimento g={g} />
                    </ItemDeslizavel>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="dica">Deslize para a esquerda para apagar.</p>
        </section>
      )}

      {folha && <FolhaCaixinha tipo={folha} aoFechar={() => setFolha(null)} />}
    </div>
  )
}

function LinhaMovimento({ g }: { g: Guardado }) {
  const deposito = g.tipo === 'guardar'
  return (
    <div className="linha-gasto">
      <span className="linha-icone" aria-hidden="true">
        <IconeCaixinha />
      </span>
      <span className="linha-texto">
        <strong>{g.descricao || (deposito ? 'Depósito' : 'Retirada')}</strong>
        <small>
          {deposito ? 'Depósito' : 'Retirada'}
          {g.criado_em ? ` · ${dataCurta(g.criado_em.slice(0, 10))}` : ''}
        </small>
      </span>
      <span className="linha-valor">
        <strong className={deposito ? 'positivo' : undefined}>
          {deposito ? '+' : '−'}
          {formatarReais(g.valor_centavos)}
        </strong>
      </span>
    </div>
  )
}

/** Depositar (com de onde veio o dinheiro) ou retirar (com para onde foi). */
function FolhaCaixinha({ tipo, aoFechar }: { tipo: 'guardar' | 'retirar'; aoFechar: () => void }) {
  const { hoje, executar, avisar } = useEstado()
  const [texto, setTexto] = useState('')
  const [descricao, setDescricao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const deposito = tipo === 'guardar'

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault()
    const valor = lerReais(texto)
    if (!valor || valor <= 0) return setErro('Digite um valor válido.')
    if (!descricao.trim()) return setErro(deposito ? 'Escreva de onde veio o dinheiro.' : 'Escreva para que foi o dinheiro.')
    setSalvando(true)
    const ok = await executar(() => repo.criarGuardado({ mes: mesDe(hoje), valor_centavos: valor, tipo, descricao: descricao.trim() }))
    setSalvando(false)
    if (ok) {
      avisar(deposito ? `${formatarReais(valor)} na caixinha.` : `${formatarReais(valor)} saíram da caixinha.`)
      aoFechar()
    }
  }

  return (
    <Folha titulo={deposito ? 'Depositar na caixinha' : 'Retirar da caixinha'} aoFechar={aoFechar}>
      <form className="form-gasto" onSubmit={salvar} noValidate>
        <label className="campo-valor">
          <span>Valor</span>
          <div>
            <span className="campo-valor-moeda">R$</span>
            <input
              inputMode="decimal"
              placeholder="0,00"
              value={texto}
              onChange={(e) => setTexto(e.target.value.replace(/[^\d.,]/g, ''))}
              autoFocus
              aria-label="Valor"
            />
          </div>
        </label>
        <label className="campo">
          <span>{deposito ? 'De onde veio o dinheiro?' : 'Para que foi?'}</span>
          <input
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder={deposito ? 'Ex.: sobra de novembro, presente da vó' : 'Ex.: tênis, viagem'}
          />
        </label>
        {deposito && (
          <div className="chips" aria-label="Sugestões">
            {ORIGENS.map((o) => (
              <button key={o} type="button" className={`chip${descricao === o ? ' ativo' : ''}`} onClick={() => setDescricao(o)}>
                {o}
              </button>
            ))}
          </div>
        )}
        {erro && <p className="erro">{erro}</p>}
        <button type="submit" className="botao-principal botao-nubank" disabled={salvando}>
          {salvando ? 'Salvando…' : deposito ? 'Depositar' : 'Retirar'}
        </button>
      </form>
    </Folha>
  )
}
