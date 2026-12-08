/** Rotas que pertencem à área Banco (Nubank e Caju). */
export function ehAreaBanco(caminho: string): boolean {
  return /^\/(nubank|caju|busca|assinaturas|caixinha|fechamento|compras-futuras)(\/|$)/.test(caminho)
}
