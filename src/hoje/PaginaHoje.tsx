import { useState } from 'react'
import { Link } from 'react-router-dom'
import { IconeCaixinha, IconeProximo, Logo } from '../componentes/icones'
import { BotaoMenu } from '../componentes/MenuLateral'
import { useEstado } from '../estado'
import { useFaculdade } from '../faculdade/estado'
import { formatarNota, prazoAtividade, provasProximas } from '../faculdade/regras'
import { repoFaculdade } from '../faculdade/repo'
import { modoDemonstracao } from '../data/repo'
import { avisosDinheiro } from '../lib/avisos'
import { lerUltimoBackup, precisaBackup } from '../lib/backup'
import { resumoCaixinha } from '../lib/caixinha'
import { cajuAtivo } from '../lib/caju'
import { cardCaju, resumoNubank } from '../lib/calculos'
import { dataCurta, mesDe } from '../lib/datas'
import { formatarReais } from '../lib/dinheiro'
import { alertasFaculdade, atividadesUrgentes, dataPorExtenso, saudacao } from './resumo'

/** Quantos avisos aparecem antes do "Ver todos". */
const AVISOS_VISIVEIS = 3

/**
 * Tela inicial, simples: o dinheiro em três linhas, os próximos compromissos da faculdade e os avisos
 * mais importantes.
 */
export default function PaginaHoje() {
  const { dados, hoje } = useEstado()
  const faculdade = useFaculdade()
  const [todosAvisos, setTodosAvisos] = useState(false)
  const nubank = resumoNubank(dados, mesDe(hoje), hoje)
  const caju = cardCaju(dados, mesDe(hoje), hoje)
  const caixinha = resumoCaixinha(dados).total
  const provas = provasProximas(faculdade.dados, hoje)
  const atividades = atividadesUrgentes(faculdade.dados.atividades, hoje)
  const comProva = new Set(provas.filter((p) => p.precisa !== null).map((p) => p.disciplina?.id))

  // Avisos de dinheiro e da faculdade numa lista só, os graves primeiro.
  const avisos: { chave: string; titulo: string; texto: string; rota: string; grave: boolean }[] = [
    ...avisosDinheiro(dados, hoje),
    ...alertasFaculdade(faculdade.dados)
      .filter((a) => !(a.tipo === 'nota' && comProva.has(a.disciplina.id)))
      .map((a) => ({
        chave: `${a.tipo}-${a.disciplina.id}`,
        titulo: a.disciplina.nome,
        texto: a.texto,
        rota: a.tipo === 'faltas' ? '/faculdade/faltas' : '/faculdade/notas',
        grave: a.grave,
      })),
  ]
  if (!modoDemonstracao && precisaBackup(lerUltimoBackup(), hoje)) {
    avisos.push({ chave: 'backup', titulo: 'Backup', texto: 'Baixe a cópia de segurança do mês', rota: '/ajustes', grave: false })
  }
  avisos.sort((a, b) => Number(b.grave) - Number(a.grave))
  const avisosMostrados = todosAvisos ? avisos : avisos.slice(0, AVISOS_VISIVEIS)

  // Próximos dias: provas e entregas numa lista só, em ordem de data (até 4).
  const proximos = [
    ...provas.map((p) => ({
      chave: `prova-${p.nota.id}`,
      dias: p.dias,
      titulo: `${p.nota.descricao}${p.disciplina ? ` · ${p.disciplina.nome}` : ''}`,
      detalhe: p.precisa !== null ? `Prova · precisa de ${formatarNota(p.precisa)}` : 'Prova',
      prazo: p.dias === 0 ? 'Hoje' : p.dias === 1 ? 'Amanhã' : dataCurta(p.nota.data!),
      nivel: p.dias <= 3 ? 'hoje' : 'perto',
      atividade: null as string | null,
    })),
    ...atividades.map((a) => {
      const disc = faculdade.dados.disciplinas.find((d) => d.id === a.disciplina_id)
      const prazo = prazoAtividade(a, hoje)
      return {
        chave: `ativ-${a.id}`,
        dias: Math.round((new Date(a.entrega).getTime() - new Date(hoje).getTime()) / 86400000),
        titulo: a.titulo,
        detalhe: disc ? `Entrega · ${disc.nome}` : 'Entrega',
        prazo: prazo.texto,
        nivel: prazo.nivel,
        atividade: a.id,
      }
    }),
  ]
    .sort((a, b) => a.dias - b.dias)
    .slice(0, 4)
  const semFaculdade = !faculdade.carregando && !faculdade.erro && !faculdade.dados.disciplinas.length

  const linhaDinheiro = (para: string, icone: React.ReactNode, rotulo: string, valor: number) => (
    <Link to={para} className="hoje-linha">
      <span className="hoje-linha-icone">{icone}</span>
      <span className="hoje-linha-rotulo">{rotulo}</span>
      <strong className={valor < 0 ? 'negativo-texto' : undefined}>{formatarReais(valor)}</strong>
      <IconeProximo tamanho={16} />
    </Link>
  )

  return (
    <div className="pagina pagina-hoje hoje-simples">
      <header className="topo">
        <div className="topo-com-menu">
          <BotaoMenu />
          <h1>{saudacao()}, Lucas</h1>
        </div>
        <p className="data-hoje">{dataPorExtenso(hoje)}</p>
      </header>

      <section className="hoje-bloco">
        <h2>Dinheiro</h2>
        <div className="hoje-cartao">
          {linhaDinheiro('/nubank', <Logo aba="nubank" tamanho={22} />, 'Livre no Nubank', nubank.livre)}
          {cajuAtivo(mesDe(hoje)) && linhaDinheiro('/caju', <Logo aba="caju" tamanho={22} />, 'Saldo no Caju', caju.saldo)}
          {linhaDinheiro('/caixinha', <IconeCaixinha tamanho={18} />, 'Na caixinha', caixinha)}
        </div>
      </section>

      <section className="hoje-bloco">
        <h2>
          Próximos dias
          <Link to="/faculdade/calendario" className="link-secao">
            Calendário
          </Link>
        </h2>
        {faculdade.erro ? (
          <p className="vazio">A Faculdade ainda não está configurada.</p>
        ) : semFaculdade ? (
          <Link to="/faculdade" className="hoje-cartao hoje-vazio">
            Cadastre suas matérias para ver aqui as provas e entregas.
          </Link>
        ) : proximos.length === 0 ? (
          <p className="vazio">Nada de prova ou entrega nos próximos 7 dias.</p>
        ) : (
          <div className="hoje-cartao">
            {proximos.map((p) => (
              <div key={p.chave} className="hoje-linha">
                {p.atividade ? (
                  <button
                    type="button"
                    className="marcar"
                    aria-label="Marcar como entregue"
                    onClick={() => faculdade.executar(() => repoFaculdade.atualizar('atividades', p.atividade!, { feita: true }))}
                  />
                ) : (
                  <span className="hoje-etiqueta">P</span>
                )}
                <Link to="/faculdade/calendario" className="hoje-linha-texto">
                  <strong>{p.titulo}</strong>
                  <small>{p.detalhe}</small>
                </Link>
                <span className={`prazo prazo-${p.nivel}`}>{p.prazo}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {avisos.length > 0 && (
        <section className="hoje-bloco">
          <h2>Avisos</h2>
          <div className="hoje-cartao">
            {avisosMostrados.map((a) => (
              <Link key={a.chave} to={a.rota} className="hoje-linha">
                <i className={`ponto ${a.grave ? 'ponto-grave' : 'ponto-atencao'}`} />
                <span className="hoje-linha-texto">
                  <strong>{a.titulo}</strong>
                  <small>{a.texto}</small>
                </span>
                <IconeProximo tamanho={16} />
              </Link>
            ))}
          </div>
          {avisos.length > AVISOS_VISIVEIS && (
            <button type="button" className="botao-texto hoje-ver-todos" onClick={() => setTodosAvisos(!todosAvisos)}>
              {todosAvisos ? 'Mostrar menos' : `Ver todos os avisos (${avisos.length})`}
            </button>
          )}
        </section>
      )}
    </div>
  )
}
