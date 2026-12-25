/** O que a tela do terminal diz sobre a chamada. */
export type EstadoDaTela =
  | 'conectando'
  | 'ouvindo'
  | 'falando'
  | 'mudo'
  /** Em chamada, com um estado que este plugin não conhece. */
  | 'em-chamada'
  /** O Claude Code espera uma resposta da pessoa antes de abrir. */
  | 'confirmar'
  | 'sem-chamada'

const ESTADOS: Record<string, EstadoDaTela> = {
  connecting: 'conectando',
  listening: 'ouvindo',
  speaking: 'falando'
}

// A linha da chamada é a última da tela; as de cima podem ter texto da conversa.
const LINHAS_DO_RODAPE = 3
// Começa com no máximo um símbolo, então "Claude (voice): Call · …" não casa.
const LINHA_DA_CHAMADA = /^\s*(?:[^\s\w]+\s+)?Call(?: · (\w+)| (muted)\b)/u

export function lerTela(linhas: readonly string[]): EstadoDaTela {
  const cheias = linhas.filter((linha) => linha.trim() !== '')
  for (const linha of cheias.slice(-LINHAS_DO_RODAPE).reverse()) {
    const achado = LINHA_DA_CHAMADA.exec(linha)
    if (achado) {
      return achado[2] ? 'mudo' : (ESTADOS[achado[1] ?? ''] ?? 'em-chamada')
    }
  }
  return cheias.some((linha) => /^\s*Trust this folder\?/.test(linha)) ? 'confirmar' : 'sem-chamada'
}

export type Pergunta = {
  pasta: string
  /** O Claude Code não guarda o "sim" desta pasta e vai perguntar de novo. */
  soDestaSessao: boolean
  simMarcado: boolean
}

/** A pergunta de confiança na pasta, se estiver inteira na tela. */
export function lerPergunta(linhas: readonly string[]): Pergunta | null {
  const inicio = linhas.findIndex((linha) => /^\s*Trust this folder\?/.test(linha))
  const resto = inicio < 0 ? [] : linhas.slice(inicio + 1).map((linha) => linha.trim())
  const pasta = resto.find((linha) => linha !== '')
  const sim = resto.find((linha) => /^(?:❯ )?Yes, I trust this folder$/.test(linha))
  if (!pasta?.startsWith('/') || !sim) {
    return null
  }
  return {
    pasta,
    soDestaSessao: resto.some((linha) => linha.includes('Yes lasts for this session only')),
    simMarcado: sim.startsWith('❯')
  }
}
