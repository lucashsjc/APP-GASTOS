// Trava do app com Face ID / Touch ID (ou o código do aparelho), pelo WebAuthn do navegador. Fica só
// neste aparelho: protege quem pega o celular desbloqueado; o login do app continua o mesmo.

const CHAVE = 'trava-biometria'
/** Depois de quanto tempo com o app em segundo plano ele pede o Face ID de novo. */
export const BLOQUEIA_DEPOIS_MS = 5 * 60 * 1000

function paraBase64(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

function deBase64(texto: string): Uint8Array {
  return Uint8Array.from(atob(texto), (c) => c.charCodeAt(0))
}

const aleatorio = (n: number) => crypto.getRandomValues(new Uint8Array(n))

/** O id da credencial cadastrada neste aparelho (null = trava desligada). */
export function credencialSalva(): string | null {
  try {
    return localStorage.getItem(CHAVE)
  } catch {
    return null
  }
}

export function desligarTrava() {
  try {
    localStorage.removeItem(CHAVE)
  } catch {
    /* sem localStorage: já está desligada */
  }
}

/** O aparelho tem Face ID, Touch ID, Windows Hello ou parecido disponível para o navegador. */
export async function biometriaDisponivel(): Promise<boolean> {
  try {
    return (
      typeof window !== 'undefined' &&
      'PublicKeyCredential' in window &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    )
  } catch {
    return false
  }
}

/** Cadastra o Face ID deste aparelho e liga a trava. Lança erro se a pessoa cancelar. */
export async function ligarTrava(): Promise<void> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: aleatorio(32),
      rp: { name: 'Minha rotina' },
      user: { id: aleatorio(16), name: 'minha-rotina', displayName: 'Minha rotina' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null
  if (!cred) throw new Error('Cadastro cancelado.')
  localStorage.setItem(CHAVE, paraBase64(cred.rawId))
}

/** Pede o Face ID. Resolve true se a pessoa confirmou. */
export async function pedirBiometria(): Promise<boolean> {
  const id = credencialSalva()
  if (!id) return true
  try {
    const resposta = await navigator.credentials.get({
      publicKey: {
        challenge: aleatorio(32),
        allowCredentials: [{ type: 'public-key', id: deBase64(id) }],
        userVerification: 'required',
        timeout: 60000,
      },
    })
    return resposta !== null
  } catch {
    return false
  }
}
