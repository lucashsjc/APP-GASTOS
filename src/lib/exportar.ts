// Cópia de segurança: todos os dados num .xlsx, uma aba para cada tabela.

import type { Dados } from '../data/types'
import type { AbaXlsx } from './xlsx'

const ABA = { nubank: 'Nubank', caju: 'Caju' }
const FORMA = { credito: 'Crédito', debito: 'Débito' }
const SITUACAO = { a_fazer: 'A fazer', andamento: 'Em andamento', entregue: 'Entregue' }
const TIPO = { unico: 'Uma vez', certo_unico: 'Certo do mês', parcela: 'Parcela' }

export function montarExportacao(dados: Dados): AbaXlsx[] {
  return [
    {
      nome: 'Gastos',
      colunas: ['Data', 'Cartão', 'Descrição', 'Valor', 'Categoria', 'Tipo', 'Forma', 'Parcela', 'Caiu (à mão)', 'Pago', 'Observação', 'À parte', 'Dinheiro à parte', 'Desconta em', 'Horário'],
      linhas: [...dados.gastos]
        .sort((a, b) => a.data.localeCompare(b.data))
        .map((g) => [
          { data: g.data },
          ABA[g.aba],
          g.descricao,
          { centavos: g.valor_centavos },
          g.categoria,
          TIPO[g.tipo],
          g.forma ? FORMA[g.forma] : '',
          g.parcela_numero ? `${g.parcela_numero} de ${g.parcela_total}` : '',
          g.caiu_manual ? 'Sim' : '',
          g.pago ? 'Pago' : 'Não pago',
          g.observacao,
          g.separado ? 'Sim' : '',
          g.dinheiro_a_parte ? 'Sim' : '',
          g.mes_conta ? `${g.mes_conta.slice(5)}/${g.mes_conta.slice(0, 4)}` : '',
          g.hora ?? '',
        ]),
    },
    {
      nome: 'Todo mês',
      colunas: ['Cartão', 'Descrição', 'Valor', 'Dia', 'Categoria', 'Forma', 'Início', 'Fim', 'Observação', 'À parte', 'Dinheiro à parte'],
      linhas: dados.recorrencias.map((r) => [
        ABA[r.aba],
        r.descricao,
        { centavos: r.valor_centavos },
        r.dia,
        r.categoria,
        r.forma ? FORMA[r.forma] : '',
        r.inicio,
        r.fim ?? '',
        r.observacao,
        r.separado ? 'Sim' : '',
        r.dinheiro_a_parte ? 'Sim' : '',
      ]),
    },
    {
      nome: 'Recebidos (Nubank)',
      colunas: ['Mês', 'Valor'],
      linhas: [...dados.recebidos]
        .sort((a, b) => a.mes.localeCompare(b.mes))
        .map((r) => [r.mes, { centavos: r.valor_centavos }]),
    },
    {
      nome: 'Depósitos (Caju)',
      colunas: ['Data', 'Valor', 'Vale para', 'Carteira'],
      linhas: [...dados.depositos]
        .sort((a, b) => a.data.localeCompare(b.data))
        .map((d) => [
          { data: d.data },
          { centavos: d.valor_centavos },
          d.mes_conta ? `${d.mes_conta.slice(5)}/${d.mes_conta.slice(0, 4)}` : '',
          d.carteira === 'mobilidade' ? 'Mobilidade' : 'Refeição',
        ]),
    },
    {
      nome: 'Caixinha',
      colunas: ['Mês', 'Movimento', 'Valor', 'Descrição'],
      linhas: [...(dados.guardados ?? [])]
        .sort((a, b) => a.mes.localeCompare(b.mes))
        .map((g) => [`${g.mes.slice(5)}/${g.mes.slice(0, 4)}`, g.tipo === 'guardar' ? 'Depósito' : 'Retirada', { centavos: g.valor_centavos }, g.descricao]),
    },
    {
      nome: 'Limites',
      colunas: ['Cartão', 'Categoria', 'Limite por mês'],
      linhas: (dados.limites ?? []).map((l) => [ABA[l.aba], l.categoria, { centavos: l.valor_centavos }]),
    },
    {
      nome: 'Compras futuras',
      colunas: ['Nome', 'Valor'],
      linhas: (dados.desejos ?? []).map((d) => [d.nome, { centavos: d.valor_centavos }]),
    },
    {
      nome: 'Projetos UNIVAP',
      colunas: ['Projeto', 'Matéria', 'Grupo', 'Situação', 'Entrega', 'Anotação'],
      linhas: (dados.projetos ?? []).map((p) => [
        p.nome,
        p.materia,
        p.grupo,
        SITUACAO[p.status],
        p.entrega ? { data: p.entrega } : '',
        p.observacao,
      ]),
    },
  ]
}
