import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const LIMITE_MS = 5_000

function caminhoDaCli(): string {
  const dados = process.env.ORCA_USER_DATA_PATH ?? join(homedir(), '.config', 'orca')
  const opcoes = [process.env.ORCA_CLI_COMMAND, join(dados, 'linux-orca-cli-shim', 'orca')]
  return opcoes.find((caminho) => caminho && existsSync(caminho)) ?? 'orca'
}

/** As linhas da tela, ou null se o terminal acabou. Lança em qualquer outra resposta. */
export function linhasDaResposta(saida: string): string[] | null {
  const resposta = JSON.parse(saida) as {
    ok?: boolean
    error?: { code?: string }
    result?: { terminal?: { status?: string; source?: string; tail?: unknown } }
  }
  if (!resposta.ok) {
    if (resposta.error?.code === 'terminal_handle_stale') {
      return null
    }
    throw new Error(resposta.error?.code ?? 'resposta sem código de erro')
  }
  const terminal = resposta.result?.terminal
  if (terminal?.status === 'exited') {
    return null
  }
  if (terminal?.source !== 'screen' || !Array.isArray(terminal.tail)) {
    throw new Error('tela indisponível')
  }
  return terminal.tail.map(String)
}

function rodar(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    // Com erro, a CLI sai com 1 mas ainda responde em JSON.
    execFile(caminhoDaCli(), ['terminal', ...args, '--json'], { timeout: LIMITE_MS }, (erro, saida) =>
      erro && !saida ? reject(erro) : resolve(saida)
    )
  })
}

/** A leitura de terminal da API de plugins não traz a tela desenhada, só a CLI. */
export async function lerTelaDoTerminal(terminalId: string): Promise<string[] | null> {
  return linhasDaResposta(await rodar(['read', '--terminal', terminalId, '--screen']))
}

// ctrl+x h desliga a chamada do Claude Code sem interromper o que ele faz.
const TECLAS = { baixo: '\x1b[B', enter: '\r', ligar: '/voice call', desligar: '\x18h' }

/** Pela CLI porque a API só digita no espaço de trabalho em foco, e a pessoa pode ter mudado. */
export async function teclarNoTerminal(terminalId: string, tecla: keyof typeof TECLAS): Promise<void> {
  const resposta = JSON.parse(await rodar(['send', '--terminal', terminalId, '--text', TECLAS[tecla]])) as { ok?: boolean }
  if (!resposta.ok) {
    throw new Error('o terminal não aceitou a tecla')
  }
}
