import { useState } from 'react'
import { Link } from 'react-router-dom'
import { etiquetaCerto, useAcoesCerto } from '../componentes/acoesCerto'
import { GraficoMeses } from '../componentes/GraficoMeses'
import { BotaoBaixarExtrato } from '../componentes/BaixarExtrato'
import { FolhaGasto, type ModoGasto } from '../componentes/FolhaGasto'
import { FolhaDeposito } from '../componentes/FolhaDeposito'
import { FolhaValor } from '../componentes/FolhaValor'
import { IconeAnterior, IconeAssinatura, IconeBusca, IconeCategoria, IconeLapis, IconeExtrato, IconeLimite, IconeMais, IconeCaixinha, IconeProximo, IconeResumo, Logo } from '../componentes/icones'
import { SeletorMes } from '../componentes/SeletorMes'
import { IconeGasto } from '../componentes/IconeGasto'
import { ItemDeslizavel } from '../componentes/ItemDeslizavel'
import { LinhaGasto } from '../componentes/LinhaGasto'
import { CardLimites, FolhaLimites } from '../componentes/Limites'
import { CardTelemetria } from '../componentes/Telemetria'
import { Valor } from '../componentes/Valor'
import { repo } from '../data/repo'
import { definirPago } from '../data/acoes'
import type { Aba, Gasto } from '../data/types'
import { useEstado } from '../estado'
import {
  CARTEIRAS,
  cardCaju,
  carteiraDe,
  certosDoMes,
  depositosDoMes,
  outrosDoMes,
  recebidoDoMes,
  resumoNubank,
  resumoPagamento,
  type Certo,
} from '../lib/calculos'
import { dataCurta, dataNoMes, diaDe, mesDe, nomeDoMes, somarMeses } from '../lib/datas'
import { progressoMeta, resumoCaixinha } from '../lib/caixinha'
import { cajuAtivo } from '../lib/caju'
import { faturaDoMes, itensDaFatura } from '../lib/fatura'
import { formatarReais } from '../lib/dinheiro'

const NOMES: Record<Aba, string> = { nubank: 'Nubank', caju: 'Caju' }

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function porcento(parte: number, todo: number): string {
  if (todo <= 0) return parte > 0 ? '100%' : '0%'
  return `${Math.min(100, Math.max(0, (parte / todo) * 100))}%`
}

/**
 * A aba do cartão em dois jeitos: a tela simples (o que ainda tem, por carteira no Caju, e os gastos) e,
 * pelo botão "Detalhes", a tela com tudo: cartão completo, ritmo, atalhos, limites e pagamentos.
 */
export default function PaginaAba({ aba, detalhado = false, extrato = false }: { aba: Aba; detalhado?: boolean; extrato?: boolean }) {
  const { dados, hoje, mes, executar, carregando } = useEstado()
  const [folha, setFolha] = useState<ModoGasto | null>(null)
  const [folhaValor, setFolhaValor] = useState<'recebido' | 'deposito' | null>(null)
  const [editandoLimites, setEditandoLimites] = useState(false)
  const [busca, setBusca] = useState('')

  const certos = certosDoMes(dados, aba, mes, hoje)
  const outros = outrosDoMes(dados, aba, mes)
  // Tudo o que foi gasto no mês, do mais recente para o mais antigo; os gastos à parte ficam separados.
  const itens: (Certo | Gasto)[] = [...certos, ...outros].sort((a, b) => b.data.localeCompare(a.data))
  const normais = itens.filter((i) => !i.separado)
  const aParte = itens.filter((i) => i.separado)
  // Os totais deixam de fora o que foi pago com dinheiro à parte (como o card).
  const somaDasContas = (lista: (Certo | Gasto)[]) =>
    lista.filter((i) => !(aba === 'nubank' && i.dinheiro_a_parte)).reduce((s, i) => s + i.valor_centavos, 0)
  const totalDoMes = somaDasContas(normais)
  // A seção "à parte" já fica fora do total do mês: mostra a soma de tudo o que está nela.
  const totalAParte = aParte.reduce((s, i) => s + i.valor_centavos, 0)

  const acoesCerto = useAcoesCerto(aba, setFolha)
  // A lista vem separada por dia (como no extrato do Caju): a data fica no título do dia e a linha
  // mostra a categoria, o horário e, no Nubank, crédito ou débito.
  // No Caju, no lugar da categoria aparece a carteira de onde saiu (como no extrato do Caju).
  const nomeDaCarteira = (item: Certo | Gasto) => CARTEIRAS.find((c) => c.id === carteiraDe(item))!.nome
  const detalheDoDia = (item: Certo | Gasto) =>
    [
      aba === 'caju' ? nomeDaCarteira(item) : item.categoria,
      !('chave' in item) && item.hora,
      'chave' in item && etiquetaCerto(item),
      !('chave' in item) && item.mes_conta && item.mes_conta !== mesDe(item.data) && `conta em ${nomeDoMes(item.mes_conta)}`,
    ]
      .filter(Boolean)
      .join(' · ')
  const linha = (item: Certo | Gasto) =>
    'chave' in item ? (
      <li key={item.chave}>
        <ItemDeslizavel
          pergunta={acoesCerto.pergunta(item)}
          rotuloApagar={acoesCerto.rotuloApagar(item)}
          aoEditar={() => acoesCerto.editar(item)}
          aoApagar={() => acoesCerto.apagar(item)}
          aoTocar={() => acoesCerto.editar(item)}
        >
          <LinhaGasto
            {...item}
            forma={aba === 'nubank' ? item.forma : null}
            detalhe={detalheDoDia(item)}
            // No Caju a compra é paga na hora: sem "pago / não pago".
            pago={aba === 'caju' ? undefined : item.pago}
            aoAlternarPago={() => executar(() => definirPago(item, !item.pago))}
          />
        </ItemDeslizavel>
      </li>
    ) : (
      <li key={item.id}>
        <ItemDeslizavel
          pergunta={`Apagar “${item.descricao}” (${formatarReais(item.valor_centavos)})?`}
          aoEditar={() => setFolha({ aba, gasto: item })}
          aoApagar={() => executar(() => repo.excluirGastos([item.id]))}
          aoTocar={() => setFolha({ aba, gasto: item })}
        >
          <LinhaGasto
            {...item}
            forma={aba === 'nubank' ? item.forma : null}
            hora={null}
            detalhe={detalheDoDia(item)}
            pago={aba === 'caju' ? undefined : item.pago}
            aoAlternarPago={() => executar(() => definirPago(item, !item.pago))}
          />
        </ItemDeslizavel>
      </li>
    )

  const depositos = aba === 'caju' ? depositosDoMes(dados, mes) : []
  const recebido = dados.recebidos.find((r) => r.mes === mes)?.valor_centavos ?? 0

  const folhas = (
    <>
      {folha && <FolhaGasto modo={folha} aoFechar={() => setFolha(null)} />}
      {editandoLimites && <FolhaLimites aba={aba} aoFechar={() => setEditandoLimites(false)} />}
      {folhaValor === 'recebido' && (
        <FolhaValor
          titulo={`Recebido em ${nomeDoMes(mes)}`}
          inicial={recebido}
          textoBotao="Salvar recebido"
          classeBotao="botao-nubank"
          aceitaZero
          aoSalvar={(valor) => executar(() => repo.salvarRecebido(mes, valor))}
          aoFechar={() => setFolhaValor(null)}
        />
      )}
      {folhaValor === 'deposito' && (
        <FolhaDeposito
          dataInicial={mes === mesDe(hoje) ? hoje : dataNoMes(mes, diaDe(hoje))}
          aoSalvar={(depositos, data, mesConta) =>
            executar(async () => {
              for (const d of depositos) {
                await repo.criarDeposito({ aba: 'caju', data, valor_centavos: d.valor, mes_conta: mesConta, carteira: d.carteira })
              }
            })
          }
          aoFechar={() => setFolhaValor(null)}
        />
      )}
    </>
  )

  if (detalhado) {
    return (
      <div className={`pagina pagina-${aba}`}>
        <header className="topo">
          <div className="topo-linha">
            <Link to={`/${aba}`} className="voltar">
              <IconeAnterior tamanho={18} /> {NOMES[aba]}
            </Link>
          </div>
          <h1>Detalhes</h1>
          <div className="topo-linha">
            <SeletorMes />
          </div>
        </header>

        {aba === 'nubank' ? (
          <CardNubank aoEditarRecebido={() => setFolhaValor('recebido')} />
        ) : (
          <CardCajuPrincipal aoDepositar={() => setFolhaValor('deposito')} />
        )}

        <CardTelemetria
          aba={aba}
          aoLancar={(valor, parcelas) => setFolha({ aba, origem: 'topo', sugestao: { valor_centavos: valor, parcelas } })}
        />
        <nav className="atalhos" aria-label="Atalhos">
          {aba === 'nubank' && (
          <Link to="/caixinha" className="atalho">
            <IconeCaixinha tamanho={16} />
            <span>Caixinha</span>
          </Link>
        )}
        <Link to="/compras-futuras" className="atalho">
          <IconeMais tamanho={16} />
          <span>Compras futuras</span>
        </Link>
        {aba === 'nubank' && (
          <Link to="/fechamento" className="atalho">
            <IconeResumo tamanho={16} />
            <span>Fechamento</span>
          </Link>
        )}
        <Link to={`/${aba}/resumo`} className="atalho">
            <IconeResumo tamanho={16} />
            <span>Resumo</span>
          </Link>
          <button type="button" className="atalho" onClick={() => setEditandoLimites(true)}>
            <IconeLimite tamanho={16} />
            <span>Limites</span>
          </button>
          <Link to={`/${aba}/para-onde`} className="atalho">
            <IconeCategoria nome="Compras" tamanho={16} />
            <span>Categorias</span>
          </Link>
          <Link to="/assinaturas" className="atalho">
            <IconeAssinatura tamanho={16} />
            <span>Assinaturas</span>
          </Link>
          <Link to="/busca" className="atalho">
            <IconeBusca tamanho={16} />
            <span>Buscar</span>
          </Link>
        </nav>

        <GraficoMeses aba={aba} />

        <CardLimites aba={aba} aoEditar={() => setEditandoLimites(true)} />

        {aba === 'nubank' && <CardPagamentos certos={certos} outros={outros} />}

        <Link to={`/${aba}/certos`} className="card link-fixos">
          <span>
            <strong>Fixos e parcelas</strong>
            <small>Gastos de todo mês (PORTO, Spotify…) e compras parceladas, que entram sozinhos em cada mês.</small>
          </span>
          <IconeProximo tamanho={18} />
        </Link>

        {aba === 'caju' && depositos.length > 0 && (
          <section className="secao">
            <h2>Depósitos do mês</h2>
            <ul className="lista">
              {depositos
                .sort((a, b) => b.data.localeCompare(a.data))
                .map((d) => (
                  <li key={d.id}>
                    <ItemDeslizavel
                      pergunta={`Apagar o depósito de ${formatarReais(d.valor_centavos)}?`}
                      aoApagar={() => executar(() => repo.excluirDeposito(d.id))}
                    >
                      <LinhaGasto descricao="Depósito" categoria="Outros" valor_centavos={d.valor_centavos} data={d.data}
                        detalhe={[
                          CARTEIRAS.find((c) => c.id === (d.carteira ?? 'refeicao'))!.nome,
                          mesDe(d.data) !== mes && `caiu em ${dataCurta(d.data)}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        positivo
                        icone="Depósito"
                      />
                    </ItemDeslizavel>
                  </li>
                ))}
            </ul>
          </section>
        )}

        {folhas}
      </div>
    )
  }

  // Busca do Extrato: pelo nome, categoria, anotação ou valor (ex.: "uber", "mercado", "19,90").
  const termo = semAcento(busca.trim())
  const casa = (i: Certo | Gasto) =>
    !termo ||
    semAcento([i.descricao, i.categoria, i.observacao ?? '', formatarReais(i.valor_centavos)].join(' ')).includes(termo)
  const normaisVistos = normais.filter(casa)
  const aParteVistos = aParte.filter(casa)

  const listas = (
    <>
        <section className="secao">
          <h2>
            {termo ? `Achados em ${nomeDoMes(mes)}` : `Gastos de ${nomeDoMes(mes)}`}{' '}
            <span>{formatarReais(termo ? somaDasContas(normaisVistos) : totalDoMes)}</span>
          </h2>
          {carregando ? (
            <p className="vazio">Carregando…</p>
          ) : normais.length === 0 ? (
            <p className="vazio">Nenhum gasto em {nomeDoMes(mes)}. Toque no + lá em cima para registrar o que comprou.</p>
          ) : normaisVistos.length === 0 ? (
            <p className="vazio">Nada com “{busca.trim()}” em {nomeDoMes(mes)}.</p>
          ) : (
            <ListaPorDia itens={normaisVistos} linha={linha} />
          )}
          {itens.length > 0 && <p className="dica">Deslize um gasto para a esquerda para editar ou apagar.</p>}
        </section>

        {aParteVistos.length > 0 && (
          <section className="secao secao-a-parte">
            <h2>
              À parte <span>{formatarReais(termo ? aParteVistos.reduce((t, i) => t + i.valor_centavos, 0) : totalAParte)}</span>
            </h2>
            <ListaPorDia itens={aParteVistos} linha={linha} />
            <p className="dica">Não somam com os gastos do mês, mas descontam do livre para gastar.</p>
          </section>
        )}
    </>
  )

  if (extrato) {
    return (
      <div className={`pagina pagina-${aba}`}>
        <header className="topo">
          <div className="topo-linha">
            <Link to={`/${aba}`} className="voltar">
              <IconeAnterior tamanho={18} /> {NOMES[aba]}
            </Link>
          </div>
          <h1>Extrato</h1>
          <div className="topo-linha">
            <SeletorMes />
            <span className="extrato-botoes">
              <BotaoBaixarExtrato aba={aba} />
              <button type="button" className={`botao-mais botao-${aba}`} onClick={() => setFolha({ aba, origem: 'topo' })} aria-label="Novo gasto">
                <IconeMais tamanho={20} />
              </button>
            </span>
          </div>
          <label className="busca-extrato">
            <IconeBusca tamanho={16} />
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar no extrato (nome, categoria, valor)" aria-label="Buscar no extrato" />
          </label>
        </header>
        {listas}
        {folhas}
      </div>
    )
  }

  // Depois de janeiro de 2027 não tem mais Caju: a tela só avisa e deixa ver os meses anteriores.
  if (aba === 'caju' && !cajuAtivo(mes)) {
    return (
      <div className="pagina pagina-caju tela-carteira tela-roxa">
        <header className="roxo-topo">
          <div className="carteira-linha">
            <h1>Caju</h1>
            <SeletorMes />
          </div>
        </header>
        <section className="caju-encerrado">
          <Logo aba="caju" tamanho={40} />
          <h2>O Caju acabou em janeiro de 2027</h2>
          <p>Com o emprego novo, todos os gastos ficam no Nubank. Volte o mês nas setas para ver o histórico do Caju.</p>
          <Link to="/nubank" className="botao-principal">
            Ir para o Nubank
          </Link>
        </section>
      </div>
    )
  }

  // Os últimos gastos do mês (mais recentes primeiro) para o card da tela principal.
  const ultimos = [...normais].sort((x, y) => y.data.localeCompare(x.data) || horaDoItem(y).localeCompare(horaDoItem(x))).slice(0, 5)
  const abrir = (item: Certo | Gasto) => ('chave' in item ? acoesCerto.editar(item) : setFolha({ aba, gasto: item }))

  return (
    <div className={`pagina pagina-${aba} tela-carteira tela-roxa`}>
      <header className="roxo-topo">
        <div className="carteira-linha">
          <h1>{NOMES[aba]}</h1>
          <SeletorMes />
        </div>
        <AtalhosTopo aba={aba} aoDepositar={() => setFolhaValor('deposito')} />
      </header>

      <SaldoCarteira aba={aba} />

      <nav className="carteira-acoes" aria-label="Ações">
        <button type="button" className="carteira-acao principal" onClick={() => setFolha({ aba, origem: 'topo' })}>
          <span>
            <IconeMais tamanho={22} />
          </span>
          Gasto
        </button>
        <Link to={`/${aba}/extrato`} className="carteira-acao">
          <span>
            <IconeExtrato tamanho={20} />
          </span>
          Extrato
        </Link>
        {aba === 'nubank' ? (
          <Link to="/caixinha" className="carteira-acao">
            <span>
              <IconeCaixinha tamanho={20} />
            </span>
            Caixinha
          </Link>
        ) : (
          <button type="button" className="carteira-acao" onClick={() => setFolhaValor('deposito')}>
            <span>
              <IconeCarteiraAcao />
            </span>
            Depósito
          </button>
        )}
        <Link to={`/${aba}/detalhes`} className="carteira-acao">
          <span>
            <IconeGrade />
          </span>
          Mais
        </Link>
      </nav>

      {aba === 'nubank' && <CardFatura />}

      <AvisoCarteira aba={aba} aoDepositar={() => setFolhaValor('deposito')} aoEditarRecebido={() => setFolhaValor('recebido')} />

      <section className="card carteira-gastos">
        <div className="carteira-gastos-topo">
          <h2>Últimos gastos</h2>
          <Link to={`/${aba}/extrato`}>Ver tudo</Link>
        </div>
        {carregando ? (
          <p className="vazio">Carregando…</p>
        ) : ultimos.length === 0 ? (
          <p className="vazio">Nenhum gasto em {nomeDoMes(mes)}. Toque em Gasto para registrar.</p>
        ) : (
          <ul>
            {ultimos.map((item) => (
              <li key={'chave' in item ? item.chave : item.id}>
                <button type="button" className="carteira-gasto" onClick={() => abrir(item)}>
                  <IconeGasto descricao={item.descricao} categoria={item.categoria} />
                  <span className="carteira-gasto-texto">
                    <strong>{item.descricao}</strong>
                    <small>
                      {[dataCurta(item.data), horaDoItem(item)].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  <span className="carteira-gasto-valor">
                    <strong>−{formatarReais(item.valor_centavos)}</strong>
                    <small>{aba === 'caju' ? nomeDaCarteira(item) : item.forma === 'debito' ? 'Débito' : 'Crédito'}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {folhas}
    </div>
  )
}

function horaDoItem(item: Certo | Gasto): string {
  return 'chave' in item ? '' : (item.hora ?? '')
}

const IconeGrade = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
  </svg>
)

const IconeCarteiraAcao = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4v11M7 10l5 5 5-5" />
    <path d="M5 20h14" />
  </svg>
)

/** O saldo grande e centralizado, com os centavos em cinza, e a faixa de baixo (carteiras ou gasto/recebido). */
function SaldoCarteira({ aba }: { aba: Aba }) {
  const { dados, hoje, mes } = useEstado()
  if (aba === 'nubank') {
    const r = resumoNubank(dados, mes, hoje)
    return (
      <>
        <Link to="/nubank/detalhes" className="carteira-saldo">
          <span className="saldo-titulo">
            Livre para gastar <IconeProximo tamanho={18} />
          </span>
          <Valor centavos={r.livre} className={r.livre < 0 ? 'negativo' : ''} />
        </Link>
        <div className="saldo-chips">
          <span className="saldo-chip">
            <Logo aba="nubank" tamanho={18} />
            Gasto <b>{formatarReais(r.certos.total + r.outros + r.aParte)}</b>
          </span>
          {r.recebido > 0 && (
            <span className="saldo-chip">
              Recebido <b>{formatarReais(r.recebido)}</b>
            </span>
          )}
        </div>
      </>
    )
  }
  const c = cardCaju(dados, mes, hoje)
  return (
    <>
      <Link to="/caju/detalhes" className="carteira-saldo">
        <span className="saldo-titulo">
          {c.modo === 'passado' ? `Sobrou em ${nomeDoMes(mes)}` : 'Saldo no Caju'} <IconeProximo tamanho={18} />
        </span>
        <Valor centavos={c.saldo} className={c.saldo < 0 ? 'negativo' : ''} />
      </Link>
      <div className="saldo-chips">
        {c.carteiras.map((x, i) => (
          <span key={x.carteira} className="saldo-chip">
            {i === 0 && <Logo aba="caju" tamanho={18} />}
            {x.nome} <b className={x.saldo < 0 ? 'negativo-texto' : undefined}>{formatarReais(x.saldo)}</b>
          </span>
        ))}
      </div>
    </>
  )
}

/**
 * A fatura do Nubank: a do mês aberto (fecha dia 1, vence dia 8 do mês seguinte). No mês atual, se a
 * fatura do mês passado já fechou e ainda não foi paga nem venceu, ela aparece primeiro.
 */
function CardFatura() {
  const { dados, hoje, mes, executar, avisar } = useEstado()
  const [confirmando, setConfirmando] = useState(false)
  const atual = faturaDoMes(dados, mes, hoje)
  const anterior = mes === mesDe(hoje) ? faturaDoMes(dados, somarMeses(mes, -1), hoje) : null
  const pendenteAnterior = anterior && anterior.total > 0 && !anterior.paga && anterior.diasParaVencer >= -10 ? anterior : null
  const f = pendenteAnterior ?? atual
  const estado = f.paga ? 'Paga' : f.fechada ? (f.diasParaVencer < 0 ? 'Vencida' : 'Fechada') : 'Aberta'
  const detalhe = f.paga
    ? `Venceu em ${dataCurta(f.vence)}`
    : f.fechada
      ? f.diasParaVencer === 0
        ? 'Vence hoje'
        : f.diasParaVencer > 0
          ? `Vence em ${f.diasParaVencer} ${f.diasParaVencer === 1 ? 'dia' : 'dias'} (${dataCurta(f.vence)})`
          : `Venceu em ${dataCurta(f.vence)}`
      : `Fecha ${dataCurta(f.fecha)} · vence ${dataCurta(f.vence)}`
  // O botão aparece quando a fatura já fechou (do dia 1 em diante) e ainda tem algo não pago.
  const podePagar = f.fechada && !f.paga && f.total > 0

  const pagar = async () => {
    setConfirmando(false)
    const pendentes = itensDaFatura(dados, f.mes, hoje).filter((i) => !i.pago)
    const ok = await executar(async () => {
      for (const item of pendentes) await definirPago(item, true)
    })
    if (ok) avisar(`Fatura de ${nomeDoMes(f.mes)} paga.`)
  }

  return (
    <section className="card card-fatura">
      <Link to="/nubank/extrato" className="card-fatura-link">
        <div className="card-fatura-topo">
          <span>Fatura de {nomeDoMes(f.mes)}</span>
          <span className={`fatura-estado fatura-${estado.toLowerCase()}`}>{estado}</span>
        </div>
        <strong className="card-fatura-valor">{formatarReais(f.total)}</strong>
        <small>{detalhe}</small>
        {pendenteAnterior ? (
          <small className="card-fatura-proxima">
            Fatura de {nomeDoMes(mes)} (aberta): {formatarReais(atual.total)}
          </small>
        ) : (
          f.proxima > 0 && (
            <small className="card-fatura-proxima">
              Já lançado para a próxima ({nomeDoMes(somarMeses(f.mes, 1))}): {formatarReais(f.proxima)}
            </small>
          )
        )}
      </Link>
      {podePagar &&
        (confirmando ? (
          <div className="confirmar-pagamento">
            <span>
              Pagou os {formatarReais(f.total)} da fatura de {nomeDoMes(f.mes)}? Todos os gastos dela ficam como pagos.
            </span>
            <div>
              <button type="button" className="botao-texto" onClick={() => setConfirmando(false)}>
                Não
              </button>
              <button type="button" className="botao-confirmar" onClick={pagar}>
                Paguei
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="botao-pagar-fatura" onClick={() => setConfirmando(true)}>
            Paguei a fatura
          </button>
        ))}
    </section>
  )
}

/** Os dois cards do topo roxo (atalhos), como os do app do banco. */
function AtalhosTopo({ aba, aoDepositar }: { aba: Aba; aoDepositar: () => void }) {
  const { dados, hoje } = useEstado()
  if (aba === 'nubank') {
    const cofre = resumoCaixinha(dados)
    const meta = dados.metaCaixinha
    const p = meta ? progressoMeta(dados, meta, hoje) : null
    return (
      <div className="atalhos-topo">
        <Link to="/assinaturas" className="atalho-topo claro">
          <IconeAssinatura tamanho={22} />
          <span>Assinaturas do cartão</span>
        </Link>
        <Link to="/caixinha" className="atalho-topo">
          <IconeCaixinha tamanho={22} />
          <span>
            {formatarReais(cofre.total)}
            <small>Na caixinha{meta && p ? (p.atingida ? ' · meta alcançada' : ` · meta ${Math.round(p.fracao * 100)}%`) : ''}</small>
          </span>
        </Link>
      </div>
    )
  }
  return (
    <div className="atalhos-topo">
      <button type="button" className="atalho-topo claro" onClick={aoDepositar}>
        <IconeCarteiraAcao />
        <span>Registrar depósito</span>
      </button>
      <Link to="/caju/resumo" className="atalho-topo">
        <IconeResumo tamanho={22} />
        <span>Resumo do mês</span>
      </Link>
    </div>
  )
}

/** Um card em destaque: a caixinha no Nubank, ou o lembrete do recebido / depósito que falta. */
function AvisoCarteira({ aba, aoDepositar, aoEditarRecebido }: { aba: Aba; aoDepositar: () => void; aoEditarRecebido: () => void }) {
  const { dados, mes } = useEstado()
  if (aba === 'nubank') {
    if (recebidoDoMes(dados, mes) <= 0) {
      return (
        <button type="button" className="carteira-aviso" onClick={aoEditarRecebido}>
          <span className="carteira-aviso-icone">
            <IconeLapis tamanho={18} />
          </span>
          <span>
            <strong>Coloque o recebido de {nomeDoMes(mes)}</strong>
            <small>Para o app calcular o livre para gastar.</small>
          </span>
        </button>
      )
    }
    // A caixinha aparece no topo roxo.
    return null
  }
  if (depositosDoMes(dados, mes).length > 0) return null
  return (
    <button type="button" className="carteira-aviso" onClick={aoDepositar}>
      <span className="carteira-aviso-icone">
        <IconeCarteiraAcao />
      </span>
      <span>
        <strong>Registre o depósito de {nomeDoMes(mes)}</strong>
        <small>Com quanto entrou em Refeição e em Mobilidade.</small>
      </span>
    </button>
  )
}

function CardNubank({ aoEditarRecebido }: { aoEditarRecebido: () => void }) {
  const { dados, hoje, mes } = useEstado()
  const r = resumoNubank(dados, mes, hoje)
  return (
    <section className="card-principal card-nubank">
      <div className="card-principal-topo">
        <Logo aba="nubank" />
        <span>Livre para gastar</span>
      </div>
      <Valor centavos={r.livre} className={r.livre < 0 ? 'negativo' : ''} />
      <div className="barra barra-clara" aria-hidden="true">
        <span style={{ width: porcento(r.certos.total + r.outros, r.recebido) }} />
        {r.aParte > 0 && <span className="barra-outros" style={{ width: porcento(r.aParte, r.recebido) }} />}
      </div>
      <div className="card-principal-legenda">
        <span>Gasto no mês {formatarReais(r.certos.total + r.outros)}</span>
        <span>
          {r.aParte > 0
            ? `À parte ${formatarReais(r.aParte)}`
            : r.recebido > 0
              ? `${Math.round(((r.certos.total + r.outros) / r.recebido) * 100)}% do recebido`
              : ''}
        </span>
      </div>
      {r.dinheiroAParte > 0 && (
        <p className="card-principal-nota">Pago com dinheiro à parte: {formatarReais(r.dinheiroAParte)} (fora da conta)</p>
      )}
      <div className="card-principal-rodape">
        <button type="button" className="recebido" onClick={aoEditarRecebido}>
          <small>Recebido</small>
          <strong>
            {formatarReais(r.recebido)} <IconeLapis tamanho={13} />
          </strong>
        </button>
      </div>
    </section>
  )
}

function CardCajuPrincipal({ aoDepositar }: { aoDepositar: () => void }) {
  const { dados, hoje, mes } = useEstado()
  const c = cardCaju(dados, mes, hoje)
  const rotulo =
    c.modo === 'atual'
      ? 'Saldo no cartão'
      : c.modo === 'passado'
        ? `Saldo no fim de ${nomeDoMes(mes)}`
        : `Saldo previsto no fim de ${nomeDoMes(mes)}`
  return (
    <section className="card-principal card-caju">
      <div className="card-principal-topo">
        <Logo aba="caju" />
        <span>{rotulo}</span>
      </div>
      <Valor centavos={c.saldo} className={c.saldo < 0 ? 'negativo' : ''} />
      {c.modo === 'atual' && (
        <p className="aviso-por-dia">
          {c.porDia === null ? (
            <strong>Saldo esgotado</strong>
          ) : (
            <>
              <strong>{formatarReais(c.porDia)}</strong> por dia · {c.diasRestantes} {c.diasRestantes === 1 ? 'dia' : 'dias'} até o fim do mês
            </>
          )}
        </p>
      )}
      {c.modo === 'futuro' && (
        <p className="aviso-por-dia">Depósitos que valem para {nomeDoMes(mes)} menos os gastos já previstos nele.</p>
      )}
      <div className="carteiras-caju">
        {c.carteiras.map((x) => (
          <div key={x.carteira} className="carteira-caju">
            <small>{x.nome}</small>
            <strong className={x.saldo < 0 ? 'negativo' : undefined}>{formatarReais(x.saldo)}</strong>
            {c.modo === 'atual' && <span>{x.porDia === null ? 'acabou' : `${formatarReais(x.porDia)}/dia`}</span>}
          </div>
        ))}
      </div>
      <div className="card-principal-rodape">
        <button type="button" className="botao-claro" onClick={aoDepositar}>
          + Registrar depósito
        </button>
      </div>
    </section>
  )
}

/** Quanto do mês já está pago e quanto falta, com o atalho para marcar tudo como pago. */
function CardPagamentos({ certos, outros }: { certos: Certo[]; outros: Gasto[] }) {
  const { executar, avisar } = useEstado()
  const [confirmando, setConfirmando] = useState(false)
  const itens = [...certos, ...outros]
  if (!itens.length) return null
  const r = resumoPagamento(itens)
  const pendentes = itens.filter((i) => !i.pago)

  const marcarTudo = async () => {
    setConfirmando(false)
    const ok = await executar(async () => {
      for (const item of pendentes) await definirPago(item, true)
    })
    if (ok) avisar(`${pendentes.length} ${pendentes.length === 1 ? 'gasto marcado' : 'gastos marcados'} como pago.`)
  }

  return (
    <section className="card card-pagamentos">
      <div className="card-pagamentos-linha">
        <span>
          <small>Pago</small>
          <strong className="positivo">{formatarReais(r.pago)}</strong>
        </span>
        <span>
          <small>Não pago</small>
          <strong className={r.naoPago > 0 ? 'negativo-texto' : undefined}>{formatarReais(r.naoPago)}</strong>
        </span>
        {pendentes.length > 0 && !confirmando && (
          <button type="button" className="botao-secundario" onClick={() => setConfirmando(true)}>
            Marcar tudo como pago
          </button>
        )}
      </div>
      {confirmando && (
        <div className="confirmar-pagamento">
          <span>
            Marcar {pendentes.length} {pendentes.length === 1 ? 'gasto' : 'gastos'} deste mês como pago?
          </span>
          <div>
            <button type="button" className="botao-texto" onClick={() => setConfirmando(false)}>
              Não
            </button>
            <button type="button" className="botao-confirmar" onClick={marcarTudo}>
              Marcar
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/** Os gastos separados por dia, com a data no título (do mais recente para o mais antigo). */
function ListaPorDia({ itens, linha }: { itens: (Certo | Gasto)[]; linha: (item: Certo | Gasto) => React.ReactNode }) {
  const dias = new Map<string, (Certo | Gasto)[]>()
  for (const item of itens) dias.set(item.data, [...(dias.get(item.data) ?? []), item])
  const horaDe = (i: Certo | Gasto) => ('chave' in i ? '' : (i.hora ?? ''))
  return (
    <div className="lista-por-dia">
      {[...dias.entries()]
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([data, doDia]) => (
          <section key={data} className="dia-grupo">
            <h3 className="dia-titulo">{dataPorExtenso(data)}</h3>
            <ul className="lista lista-dia">{[...doDia].sort((a, b) => horaDe(b).localeCompare(horaDe(a))).map(linha)}</ul>
          </section>
        ))}
    </div>
  )
}

/** "9 de novembro de 2026". */
function dataPorExtenso(data: string): string {
  const [ano, mes, dia] = data.split('-')
  return `${Number(dia)} de ${nomeDoMes(`${ano}-${mes}`)} de ${ano}`
}
