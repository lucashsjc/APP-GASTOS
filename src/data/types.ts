// Tipos do app. Dinheiro sempre em centavos (inteiros); datas como texto AAAA-MM-DD e meses
// como AAAA-MM, sempre no fuso de São Paulo (ver src/lib/datas.ts).

export type Aba = 'nubank' | 'caju'
export type Forma = 'credito' | 'debito'

/**
 * - `unico`: gasto de uma vez (entra em "Outros gastos").
 * - `certo_unico`: gasto certo só deste mês (ou a ocorrência de um "todo mês" ajustada à mão).
 * - `parcela`: uma parcela de uma compra parcelada.
 */
export type TipoGasto = 'unico' | 'certo_unico' | 'parcela'

export interface Gasto {
  id: string
  aba: Aba
  /** Só no Nubank; no Caju é sempre null. */
  forma: Forma | null
  descricao: string
  valor_centavos: number
  data: string
  categoria: string
  tipo: TipoGasto
  /** Quando preenchido, este gasto substitui a ocorrência daquele "todo mês" no mês da data. */
  recorrencia_id: string | null
  /** Liga as parcelas de uma mesma compra. */
  grupo_id: string | null
  parcela_numero: number | null
  parcela_total: number | null
  /** Marcado à mão como já caído (mesmo com data futura). */
  caiu_manual: boolean | null
  /** Controle do Lucas: já pagou (ex.: a fatura) ou não. */
  pago: boolean
  /** Anotação livre, mostrada embaixo do gasto (ex.: com qual dinheiro foi pago). */
  observacao: string
  /** Gasto "à parte": aparece separado e não soma com os outros gastos do mês (mas desconta do livre). */
  separado: boolean
  /** Pago com dinheiro à parte: fica na lista, mas fora das contas do card (livre, barra, gasto no mês). */
  dinheiro_a_parte: boolean
  /** Mês (AAAA-MM) em que o gasto desconta, quando não é o mês da data (ex.: comprou no fim do mês com o Caju do mês seguinte). */
  mes_conta: string | null
  /** Horário da compra (HH:MM), se foi informado. */
  hora: string | null
  /** Carteira do Caju de onde sai (null = pela categoria: Transporte → mobilidade, o resto → refeição). */
  carteira: Carteira | null
}

/** As carteiras do Caju: cada uma recebe o seu dinheiro e paga os seus gastos. */
export type Carteira = 'refeicao' | 'mobilidade'

/** Ao criar, os campos de controle são opcionais (não pago, sem observação, nada à parte). */
export type NovoGasto = Omit<Gasto, 'id' | 'pago' | 'observacao' | 'separado' | 'dinheiro_a_parte' | 'mes_conta' | 'hora' | 'carteira'> & {
  hora?: string | null
  carteira?: Carteira | null
  pago?: boolean
  observacao?: string
  separado?: boolean
  dinheiro_a_parte?: boolean
  mes_conta?: string | null
}

export interface Recorrencia {
  id: string
  aba: Aba
  forma: Forma | null
  descricao: string
  valor_centavos: number
  /** Dia do mês em que cai (1 a 31; em meses curtos, cai no último dia). */
  dia: number
  categoria: string
  /** Primeiro mês (AAAA-MM). */
  inicio: string
  /** Último mês (AAAA-MM), ou null enquanto não for encerrada. */
  fim: string | null
  observacao: string
  /** "À parte": cada ocorrência aparece separada e não soma com os outros gastos do mês. */
  separado: boolean
  /** Pago com dinheiro à parte (vale para todas as ocorrências). */
  dinheiro_a_parte: boolean
}

export type NovaRecorrencia = Omit<Recorrencia, 'id' | 'observacao' | 'separado' | 'dinheiro_a_parte'> & {
  observacao?: string
  separado?: boolean
  dinheiro_a_parte?: boolean
}

export interface Recebido {
  id: string
  aba: 'nubank'
  mes: string
  valor_centavos: number
}

export interface Deposito {
  id: string
  aba: 'caju'
  data: string
  valor_centavos: number
  /** Mês (AAAA-MM) para o qual o depósito vale, quando não é o mês da data (ex.: caiu no fim do mês para o seguinte). */
  mes_conta?: string | null
  /** Carteira do Caju que recebeu (null = refeição). */
  carteira?: Carteira | null
}

export type NovoDeposito = Omit<Deposito, 'id'>

/** Limite do mês para uma categoria num cartão (ex.: Alimentação no Nubank até R$ 200). */
export interface Limite {
  id: string
  aba: Aba
  categoria: string
  valor_centavos: number
}

/**
 * Movimento da caixinha: um depósito ("guardar") ou uma retirada, com a descrição de onde veio ou
 * para onde foi o dinheiro. A caixinha é à parte: não muda o livre do mês.
 */
export interface Guardado {
  id: string
  /** Mês (AAAA-MM) do movimento. */
  mes: string
  valor_centavos: number
  tipo: 'guardar' | 'retirar'
  descricao: string
  /** Quando foi registrado (vem do banco). */
  criado_em?: string
}

export type NovoGuardado = Omit<Guardado, 'id' | 'criado_em'>

/** Meta da caixinha: juntar um valor até um mês (ex.: R$ 2.000 até 2027-07), com um nome opcional. */
export interface MetaCaixinha {
  nome: string
  valor_centavos: number
  /** Mês limite, AAAA-MM. */
  prazo: string
}

export type StatusProjeto = 'a_fazer' | 'andamento' | 'entregue'

/** Projeto da UNIVAP: nome, matéria, grupo, situação e a data de entrega. */
export interface ProjetoUnivap {
  id: string
  nome: string
  materia: string
  grupo: string
  status: StatusProjeto
  /** AAAA-MM-DD, ou null sem data. */
  entrega: string | null
  observacao: string
}

export type NovoProjetoUnivap = Omit<ProjetoUnivap, 'id'>

/** Compra futura (lista de desejos). */
export interface Desejo {
  id: string
  nome: string
  valor_centavos: number
}

export interface Dados {
  gastos: Gasto[]
  recorrencias: Recorrencia[]
  recebidos: Recebido[]
  depositos: Deposito[]
  /** Opcional: antes do supabase/015_limites.sql, vem vazio. */
  limites?: Limite[]
  /** Opcional: antes do supabase/016_cofrinho.sql, vem vazio. */
  guardados?: Guardado[]
  /** Meta da caixinha (null = sem meta). Opcional: antes do supabase/018_meta_caixinha.sql, vem vazia. */
  metaCaixinha?: MetaCaixinha | null
  /** Compras futuras. Opcional: antes do supabase/016_cofrinho.sql, vem vazio. */
  desejos?: Desejo[]
  /** Projetos da UNIVAP. Opcional: antes do supabase/017_projetos_univap.sql, vem vazio. */
  projetos?: ProjetoUnivap[]
}
