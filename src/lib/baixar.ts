/** Baixa um arquivo gerado no navegador (planilha, PDF) com o nome dado. */
export function baixarArquivo(conteudo: Blob | Uint8Array, nome: string, tipo?: string) {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo as BlobPart], { type: tipo })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
