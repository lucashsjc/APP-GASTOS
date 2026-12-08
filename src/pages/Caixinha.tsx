import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Folha } from '../componentes/Folha'
import { IconeAnterior, IconeCaixinha, IconeProximo } from '../componentes/icones'
import { ItemDeslizavel } from '../componentes/ItemDeslizavel'
import { Valor } from '../componentes/Valor'
import { repo } from '../data/repo'
import type { Guardado } from '../data/types'
import { useEstado } from '../estado'
import { progressoMeta, resumoCaixinha } from '../lib/caixinha'
import { dataCurta, mesDe, nomeDoMes, somarMeses, tituloDoMes } from '../lib/datas'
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
  const [folha, setFolha] = useState<'guardar' | 'retirar' | 'meta' | null>(null)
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

      <CardMeta aoEditar={() => setFolha('meta')} />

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

      {folha === 'meta' && <FolhaMeta aoFechar={() => setFolha(null)} />}
      {(folha === 'guardar' || folha === 'retirar') && <FolhaCaixinha tipo={folha} aoFechar={() => setFolha(null)} />}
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

/** A meta da caixinha: barra de progresso, quanto falta e quanto depositar por mês até o prazo. */
function CardMeta({ aoEditar }: { aoEditar: () => void }) {
  const { dados, hoje } = useEstado()
  const meta = dados.metaCaixinha
  if (!meta) {
    return (
      <button type="button" className="card link-fixos meta-criar" onClick={aoEditar}>
        <span>
          <strong>Criar uma meta</strong>
          <small>Ex.: juntar R$ 2.000 até julho. O app mostra quanto depositar por mês.</small>
        </span>
        <IconeProximo tamanho={18} />
      </button>
    )
  }
  const p = progressoMeta(dados, meta, hoje)
  const total = resumoCaixinha(dados).total
  return (
    <section className="card cofrinho-meta">
      <div className="limites-topo">
        <h2>{meta.nome ? `Meta: ${meta.nome}` : 'Meta da caixinha'}</h2>
        <button type="button" className="botao-texto" onClick={aoEditar}>
          Mudar
        </button>
      </div>
      <div className="limite-linha">
        <span>Até {tituloDoMes(meta.prazo, mesDe(hoje)).toLowerCase()}</span>
        <span className="limite-valores">
          <b>{formatarReais(Math.max(0, total))}</b> de {formatarReais(meta.valor_centavos)}
        </span>
      </div>
      <div className={`limite-barra ${p.atingida ? 'completa' : ''}`} aria-hidden="true">
        <span style={{ width: `${p.fracao * 100}%` }} />
      </div>
      {p.atingida ? (
        <small className="cofrinho-ok">Meta alcançada 🎉</small>
      ) : p.atrasada ? (
        <small className="meta-texto atrasada">
          O prazo passou e faltam {formatarReais(p.falta)}. Toque em Mudar para escolher um novo prazo.
        </small>
      ) : (
        <small className="meta-texto">
          Faltam <b>{formatarReais(p.falta)}</b>: deposite <b>{formatarReais(p.porMes)}</b> por mês
          {p.meses === 1 ? ' (só este mês)' : ` nos próximos ${p.meses} meses`}.
          {p.noMes > 0 && ` Este mês já foram ${formatarReais(p.noMes)}.`}
        </small>
      )}
    </section>
  )
}

function FolhaMeta({ aoFechar }: { aoFechar: () => void }) {
  const { dados, hoje, executar, avisar } = useEstado()
  const atual = mesDe(hoje)
  const meta = dados.metaCaixinha
  const [nome, setNome] = useState(meta?.nome ?? '')
  const [texto, setTexto] = useState(meta ? formatarReais(meta.valor_centavos).replace('R$', '').trim() : '')
  const [prazo, setPrazo] = useState(meta?.prazo && meta.prazo >= atual ? meta.prazo : somarMeses(atual, 6))
  const [erro, setErro] = useState<string | null>(null)
  const meses = Array.from({ length: 37 }, (_, i) => somarMeses(atual, i))

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault()
    const valor = lerReais(texto)
    if (!valor || valor <= 0) return setErro('Digite quanto quer juntar.')
    if (await executar(() => repo.salvarMetaCaixinha({ nome: nome.trim(), valor_centavos: valor, prazo }))) {
      avisar(`Meta: ${formatarReais(valor)} até ${nomeDoMes(prazo)}.`)
      aoFechar()
    }
  }

  const tirar = async () => {
    if (await executar(() => repo.salvarMetaCaixinha(null))) aoFechar()
  }

  return (
    <Folha titulo={meta ? 'Mudar a meta' : 'Meta da caixinha'} aoFechar={aoFechar}>
      <form className="form-gasto" onSubmit={salvar} noValidate>
        <label className="campo-valor">
          <span>Quanto quer juntar</span>
          <div>
            <span className="campo-valor-moeda">R$</span>
            <input
              inputMode="decimal"
              placeholder="0,00"
              value={texto}
              onChange={(e) => setTexto(e.target.value.replace(/[^\d.,]/g, ''))}
              autoFocus={!meta}
              aria-label="Valor da meta"
            />
          </div>
        </label>
        <label className="campo">
          <span>Até quando</span>
          <select value={prazo} onChange={(e) => setPrazo(e.target.value)}>
            {meses.map((m) => (
              <option key={m} value={m}>
                {tituloDoMes(m)}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Para quê (opcional)</span>
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: viagem, reserva, PS5" />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <button type="submit" className="botao-principal botao-nubank">
          Salvar meta
        </button>
        {meta && (
          <button type="button" className="botao-texto botao-apagar-falta" onClick={tirar}>
            Tirar a meta
          </button>
        )}
      </form>
    </Folha>
  )
}
