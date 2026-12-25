export type Conversa = {
  sessionId: string
  agent: string
  title: string
  updatedAt: number
  running: boolean
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const TITULO_MAXIMO = 40

/** A conversa do Claude para a qual ligar: as abertas primeiro, depois a mais recente. */
export function escolherConversa(conversas: readonly Conversa[], copias: readonly string[]): Conversa | null {
  const possiveis = conversas.filter(
    (c) => c.agent === 'claude' && UUID.test(c.sessionId) && !copias.includes(c.sessionId)
  )
  possiveis.sort((a, b) => Number(b.running) - Number(a.running) || b.updatedAt - a.updatedAt)
  return possiveis[0] ?? null
}

// O título vem do chat e vai para um shell: só letras, números e espaços passam.
function tituloSeguro(titulo: string): string {
  return titulo
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TITULO_MAXIMO)
    .trim()
}

// No Linux, o mixer mostraria a chamada como "PipeWire ALSA [versão do Claude]".
const NOME_NO_MIXER =
  `env PIPEWIRE_ALSA='{ application.name = "Orca" media.name = "Chamada com o Claude" application.icon-name = "orca-ide" }' `

/** Abre uma cópia da conversa (o original não muda) e já começa a chamada. */
export function comandoDaChamada({
  origem,
  copia,
  linux = false
}: {
  origem: Conversa | null
  copia: string
  linux?: boolean
}): string {
  const nome = `Chamada ${origem ? tituloSeguro(origem.title) : ''}`.trim()
  const conversa = origem ? `--resume ${origem.sessionId} --fork-session ` : ''
  return `${linux ? NOME_NO_MIXER : ''}claude ${conversa}--session-id ${copia} --name '${nome}' '/voice call'`
}
