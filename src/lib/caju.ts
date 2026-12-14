// O Caju acaba com a troca de emprego: o último mês com Caju é janeiro de 2027 (o depósito de 21 de
// dezembro vale para janeiro). Depois disso, todos os gastos ficam no Nubank. Testes em caju.test.ts.

export const CAJU_ULTIMO_MES = '2027-01'

/** O Caju ainda vale neste mês (AAAA-MM)? */
export function cajuAtivo(mes: string): boolean {
  return mes <= CAJU_ULTIMO_MES
}
