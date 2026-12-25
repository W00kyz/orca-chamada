const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** O id vai para um shell e vem do armazenamento: só um UUID passa. */
export function ehId(valor: unknown): valor is string {
  return typeof valor === 'string' && UUID.test(valor)
}

// No Linux, o mixer mostraria a chamada como "PipeWire ALSA [versão do Claude]".
const NOME_NO_MIXER =
  `env PIPEWIRE_ALSA='{ application.name = "Orca" media.name = "Chamada com o Claude" application.icon-name = "orca-ide" }' `

/**
 * Abre a conversa global e já começa a chamada. Sempre na pasta pessoal, porque o Claude Code só
 * continua uma conversa a partir da pasta em que ela nasceu.
 */
export function comandoDaChamada({ conversa, existe, linux = false }: { conversa: string; existe: boolean; linux?: boolean }): string {
  return `cd ~ && ${linux ? NOME_NO_MIXER : ''}claude ${existe ? '--resume' : '--session-id'} ${conversa} --name 'Chamada global' '/voice call'`
}
