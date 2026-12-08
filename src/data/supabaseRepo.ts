import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Repo } from './repo'
import type { Deposito, Desejo, Gasto, Guardado, Limite, MetaCaixinha, ProjetoUnivap, Recebido, Recorrencia } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigurado = Boolean(url && chave)

export const supabase: SupabaseClient | null = supabaseConfigurado ? createClient(url!, chave!) : null

function erro(e: { message: string } | null) {
  if (e) throw new Error(e.message)
}

// Colunas lidas (o user_id fica de fora: quem filtra é o RLS).
const COLUNAS = {
  gastos: [
    'id',
    'aba',
    'forma',
    'descricao',
    'valor_centavos',
    'data',
    'categoria',
    'tipo',
    'recorrencia_id',
    'grupo_id',
    'parcela_numero',
    'parcela_total',
    'caiu_manual',
    'pago',
    'observacao',
    'separado',
    'dinheiro_a_parte',
    'mes_conta',
    'hora',
    'carteira',
  ],
  recorrencias: [
    'id',
    'aba',
    'forma',
    'descricao',
    'valor_centavos',
    'dia',
    'categoria',
    'inicio',
    'fim',
    'observacao',
    'separado',
    'dinheiro_a_parte',
  ],
  recebidos: ['id', 'aba', 'mes', 'valor_centavos'],
  depositos: ['id', 'aba', 'data', 'valor_centavos', 'mes_conta', 'carteira'],
}

type Tabela = keyof typeof COLUNAS

/**
 * Colunas que chegaram depois do esquema inicial, com o SQL que as cria. Até o SQL ser rodado, o app
 * continua funcionando sem elas (lê sem a coluna e usa o valor padrão).
 */
const OPCIONAIS: Record<string, { sql: string; uso: string }> = {
  pago: { sql: '005_pago.sql', uso: 'marcar como pago' },
  observacao: { sql: '006_observacao_e_a_parte.sql', uso: 'guardar a observação' },
  separado: { sql: '006_observacao_e_a_parte.sql', uso: 'separar o gasto dos outros' },
  dinheiro_a_parte: { sql: '007_dinheiro_a_parte.sql', uso: 'marcar como pago com dinheiro à parte' },
  mes_conta: { sql: '008_mes_conta.sql', uso: 'descontar o gasto em outro mês' },
  hora: { sql: '012_horario_do_gasto.sql', uso: 'guardar o horário da compra' },
  carteira: { sql: '014_carteiras_do_caju.sql', uso: 'separar refeição e mobilidade no Caju' },
}

/** O SQL de uma coluna opcional, quando ela chegou numa tabela em outro SQL. */
const OPCIONAIS_POR_TABELA: Record<string, { sql: string; uso: string }> = {
  'depositos.mes_conta': { sql: '009_caju_por_mes.sql', uso: 'escolher o mês do depósito' },
}

function opcional(tabela: string, coluna: string) {
  return OPCIONAIS_POR_TABELA[`${tabela}.${coluna}`] ?? OPCIONAIS[coluna]
}

const PAGINA = 1000

export function criarRepoSupabase(): Repo {
  const db = supabase!
  const faltando: Record<Tabela, Set<string>> = {
    gastos: new Set(),
    recorrencias: new Set(),
    recebidos: new Set(),
    depositos: new Set(),
  }

  const colunas = (tabela: Tabela) => COLUNAS[tabela].filter((c) => !faltando[tabela].has(c)).join(', ')

  /** Coluna opcional citada num erro "column … does not exist" (código 42703). */
  function colunaQueFalta(tabela: Tabela, e: { code?: string; message: string } | null): string | null {
    if (e?.code !== '42703') return null
    const coluna = Object.keys(OPCIONAIS).find((c) => e.message.includes(c) && !faltando[tabela].has(c))
    if (coluna) faltando[tabela].add(coluna)
    return coluna ?? null
  }

  /**
   * Tira das gravações as colunas que pareciam faltar e só trazem o valor padrão. As que trazem
   * informação (ex.: dinheiro_a_parte = true) seguem na gravação: o SQL pode ter sido rodado com o
   * app aberto, e aí a gravação dá certo.
   */
  function preparar<T extends object>(tabela: Tabela, linha: T): T {
    const copia: Record<string, unknown> = { ...(linha as Record<string, unknown>) }
    for (const coluna of faltando[tabela]) {
      const valor = copia[coluna]
      // O horário é só informativo: sem a coluna (antes do SQL), o gasto grava sem ele.
      if (valor === undefined || valor === false || valor === '' || valor === null || coluna === 'hora') delete copia[coluna]
    }
    return copia as T
  }

  /** Erro de gravação por coluna que não existe (ou que a API ainda não conhece): explica qual SQL rodar. */
  function erroDeGravacao(tabela: Tabela, e: { code?: string; message: string } | null) {
    if (!e) return
    if (e.code === '42703' || e.code === 'PGRST204') {
      const coluna = Object.keys(OPCIONAIS).find((c) => e.message.includes(c))
      if (coluna) {
        faltando[tabela].add(coluna)
        const { sql, uso } = opcional(tabela, coluna)
        throw new Error(`Para ${uso}, rode o supabase/${sql} no Supabase (e feche e abra o app).`)
      }
    }
    erro(e)
  }

  /** Gravou com sucesso: as colunas enviadas existem. */
  function confirmarColunas(tabela: Tabela, linha: object) {
    for (const coluna of Object.keys(linha)) faltando[tabela].delete(coluna)
  }

  const comPadroes = <T extends { observacao?: string; separado?: boolean; dinheiro_a_parte?: boolean }>(linha: T) => ({
    ...linha,
    observacao: linha.observacao ?? '',
    separado: linha.separado ?? false,
    dinheiro_a_parte: linha.dinheiro_a_parte ?? false,
  })

  /** Lê a tabela inteira, de 1000 em 1000 linhas (limite padrão da API). */
  async function tudo<T>(tabela: Tabela): Promise<T[]> {
    const linhas: T[] = []
    for (let de = 0; ; de += PAGINA) {
      const { data, error } = await db
        .from(tabela)
        .select(colunas(tabela))
        .order('id')
        .range(de, de + PAGINA - 1)
      if (colunaQueFalta(tabela, error)) return tudo<T>(tabela)
      erro(error)
      linhas.push(...((data ?? []) as T[]))
      if (!data || data.length < PAGINA) return linhas
    }
  }

  /** Limites por categoria. Antes do 015_limites.sql a tabela não existe: vem vazio. */
  async function lerLimites(): Promise<Limite[]> {
    const { data, error } = await db.from('limites').select('id, aba, categoria, valor_centavos')
    if (error && (error.code === 'PGRST205' || error.code === '42P01')) return []
    erro(error)
    return (data ?? []) as Limite[]
  }

  /** Cofrinho. Antes do 016_cofrinho.sql as tabelas não existem: vem vazio. */
  async function lerCofrinho(): Promise<{ guardados: Guardado[]; meta: MetaCaixinha | null; desejos: Desejo[] }> {
    const [g, m, w] = await Promise.all([
      db.from('guardados').select('id, mes, valor_centavos, tipo, descricao, criado_em').order('criado_em'),
      db.from('cofrinho').select('meta_nome, meta_valor, meta_prazo').maybeSingle(),
      db.from('desejos').select('id, nome, valor_centavos').order('criado_em'),
    ])
    if (g.error && tabelaFalta(g.error)) return { guardados: [], meta: null, desejos: [] }
    erro(g.error)
    // Antes do 018_meta_caixinha.sql as colunas não existem (42703): segue sem meta.
    if (m.error && !tabelaFalta(m.error) && m.error.code !== '42703') erro(m.error)
    const linha = m.error ? null : (m.data as { meta_nome: string; meta_valor: number | null; meta_prazo: string | null } | null)
    if (w.error && !tabelaFalta(w.error)) erro(w.error)
    return {
      guardados: (g.data ?? []) as Guardado[],
      meta:
        linha?.meta_valor && linha.meta_prazo
          ? { nome: linha.meta_nome ?? '', valor_centavos: linha.meta_valor, prazo: linha.meta_prazo }
          : null,
      desejos: (w.data ?? []) as Desejo[],
    }
  }

  /** Projetos da UNIVAP. Antes do 017_projetos_univap.sql a tabela não existe: vem vazio. */
  async function lerProjetos(): Promise<ProjetoUnivap[]> {
    const { data, error } = await db
      .from('projetos_univap')
      .select('id, nome, materia, grupo, status, entrega, observacao')
      .order('criado_em')
    if (error && tabelaFalta(error)) return []
    erro(error)
    return (data ?? []) as ProjetoUnivap[]
  }

  function erroDosProjetos(e: { code?: string; message: string } | null) {
    if (tabelaFalta(e)) throw new Error('Para usar Projetos UNIVAP, rode o supabase/017_projetos_univap.sql no Supabase (e feche e abra o app).')
    erro(e)
  }

  function tabelaFalta(e: { code?: string } | null) {
    return e?.code === 'PGRST205' || e?.code === '42P01'
  }

  function erroDoCofrinho(e: { code?: string; message: string } | null) {
    if (tabelaFalta(e)) throw new Error('Para usar a caixinha, rode o supabase/016_cofrinho.sql no Supabase (e feche e abra o app).')
    erro(e)
  }

  function erroDeLimite(e: { code?: string; message: string } | null) {
    if (e && (e.code === 'PGRST205' || e.code === '42P01')) {
      throw new Error('Para usar limites por categoria, rode o supabase/015_limites.sql no Supabase (e feche e abra o app).')
    }
    erro(e)
  }

  return {
    async carregar() {
      const [gastos, recorrencias, recebidos, depositos, limites, cofrinho, projetos] = await Promise.all([
        tudo<Gasto>('gastos'),
        tudo<Recorrencia>('recorrencias'),
        tudo<Recebido>('recebidos'),
        tudo<Deposito>('depositos'),
        lerLimites(),
        lerCofrinho(),
        lerProjetos(),
      ])
      return {
        gastos: gastos.map((g) => ({ ...comPadroes(g), pago: g.pago ?? false, mes_conta: g.mes_conta ?? null, hora: g.hora ? g.hora.slice(0, 5) : null, carteira: g.carteira ?? null })),
        recorrencias: recorrencias.map(comPadroes),
        recebidos,
        depositos: depositos.map((d) => ({ ...d, mes_conta: d.mes_conta ?? null, carteira: d.carteira ?? null })),
        limites,
        guardados: cofrinho.guardados,
        metaCaixinha: cofrinho.meta,
        desejos: cofrinho.desejos,
        projetos,
      }
    },

    async criarGastos(novos) {
      if (!novos.length) return []
      const linhas = novos.map((g) => preparar('gastos', g))
      const { data, error } = await db.from('gastos').insert(linhas).select(colunas('gastos'))
      erroDeGravacao('gastos', error)
      confirmarColunas('gastos', linhas[0])
      return (data as unknown as Gasto[]).map((g) => ({ ...comPadroes(g), pago: g.pago ?? false, mes_conta: g.mes_conta ?? null, hora: g.hora ? g.hora.slice(0, 5) : null, carteira: g.carteira ?? null }))
    },
    async atualizarGasto(id, dados) {
      const linha = preparar('gastos', dados)
      const { error } = await db.from('gastos').update(linha).eq('id', id)
      erroDeGravacao('gastos', error)
      confirmarColunas('gastos', linha)
    },
    async excluirGastos(ids) {
      if (!ids.length) return
      const { error } = await db.from('gastos').delete().in('id', ids)
      erro(error)
    },

    async criarRecorrencia(dados) {
      const linha = preparar('recorrencias', dados)
      const { data, error } = await db.from('recorrencias').insert(linha).select(colunas('recorrencias')).single()
      erroDeGravacao('recorrencias', error)
      confirmarColunas('recorrencias', linha)
      return comPadroes(data as unknown as Recorrencia)
    },
    async atualizarRecorrencia(id, dados) {
      const linha = preparar('recorrencias', dados)
      const { error } = await db.from('recorrencias').update(linha).eq('id', id)
      erroDeGravacao('recorrencias', error)
      confirmarColunas('recorrencias', linha)
    },
    async excluirRecorrencia(id) {
      const { error } = await db.from('recorrencias').delete().eq('id', id)
      erro(error)
    },

    async salvarRecebido(mes, valorCentavos) {
      const { error } = await db
        .from('recebidos')
        .upsert({ aba: 'nubank', mes, valor_centavos: valorCentavos }, { onConflict: 'user_id,mes' })
      erro(error)
    },

    async criarDeposito(dados) {
      const linha = preparar('depositos', dados)
      const { data, error } = await db.from('depositos').insert(linha).select(colunas('depositos')).single()
      erroDeGravacao('depositos', error)
      confirmarColunas('depositos', linha)
      const deposito = data as unknown as Deposito
      return { ...deposito, mes_conta: deposito.mes_conta ?? null, carteira: deposito.carteira ?? null }
    },
    async excluirDeposito(id) {
      const { error } = await db.from('depositos').delete().eq('id', id)
      erro(error)
    },

    async criarGuardado(dados) {
      const { error } = await db.from('guardados').insert(dados)
      erroDoCofrinho(error)
    },
    async excluirGuardado(id) {
      const { error } = await db.from('guardados').delete().eq('id', id)
      erroDoCofrinho(error)
    },
    async salvarMetaCaixinha(meta) {
      const { error } = await db
        .from('cofrinho')
        .upsert(
          { meta_nome: meta?.nome ?? '', meta_valor: meta?.valor_centavos ?? null, meta_prazo: meta?.prazo ?? null },
          { onConflict: 'user_id' },
        )
      if (error?.code === '42703' || error?.code === 'PGRST204') {
        throw new Error('Para usar a meta da caixinha, rode o supabase/018_meta_caixinha.sql no Supabase (e feche e abra o app).')
      }
      erroDoCofrinho(error)
    },

    async criarDesejo(nome, valorCentavos) {
      const { error } = await db.from('desejos').insert({ nome, valor_centavos: valorCentavos })
      erroDoCofrinho(error)
    },
    async excluirDesejo(id) {
      const { error } = await db.from('desejos').delete().eq('id', id)
      erroDoCofrinho(error)
    },

    async salvarProjeto(dados, id) {
      const { error } = id
        ? await db.from('projetos_univap').update(dados).eq('id', id)
        : await db.from('projetos_univap').insert(dados)
      erroDosProjetos(error)
    },
    async excluirProjeto(id) {
      const { error } = await db.from('projetos_univap').delete().eq('id', id)
      erroDosProjetos(error)
    },

    async salvarLimite(aba, categoria, valorCentavos) {
      const { error } = await db
        .from('limites')
        .upsert({ aba, categoria, valor_centavos: valorCentavos }, { onConflict: 'user_id,aba,categoria' })
      erroDeLimite(error)
    },
    async excluirLimite(id) {
      const { error } = await db.from('limites').delete().eq('id', id)
      erroDeLimite(error)
    },
  }
}
