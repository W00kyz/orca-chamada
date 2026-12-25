import { execFile, spawn } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'

const LIMITE_MS = 20_000
const TENTATIVAS = 40

type Objeto = {
  id?: number
  type?: string
  info?: { direction?: string; props?: Record<string, unknown> }
} | null

/** As portas em que o processo da chamada recebe áudio, no retrato do `pw-dump`. */
export function entradasDaChamada(objetos: readonly unknown[], ehDaChamada: (pid: number) => boolean): number[] {
  const todos = objetos as Objeto[]
  const doTipo = (tipo: string) => todos.filter((o) => o?.type === `PipeWire:Interface:${tipo}`)
  const clientes = doTipo('Client')
    .filter((o) => ehDaChamada(Number(o?.info?.props?.['application.process.id'])))
    .map((o) => o?.id)
  const nos = doTipo('Node')
    .filter((o) => o?.info?.props?.['media.class'] === 'Stream/Input/Audio' && clientes.includes(Number(o.info.props['client.id'])))
    .map((o) => o?.id)
  return doTipo('Port')
    .filter((o) => o?.info?.direction === 'input' && nos.includes(Number(o.info.props?.['node.id'])))
    .map((o) => Number(o?.id))
}

function rodar(comando: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(comando, args, { timeout: 5_000, maxBuffer: 64 * 1024 * 1024 }, (erro, saida) => (erro ? reject(erro) : resolve(saida)))
  })
}

const NIVEIS = 5

/**
 * O id da conversa está no comando do Claude, então só esta chamada casa. Quem grava é um processo
 * auxiliar, filho dele: por isso a busca sobe pelos processos pais.
 */
export function descendeDe(pid: number, texto: string, ler: (arquivo: string) => string): boolean {
  try {
    for (let atual = pid, i = 0; atual > 1 && i < NIVEIS; i++) {
      if (ler(`/proc/${atual}/cmdline`).includes(texto)) {
        return true
      }
      atual = Number(/^PPid:\s*(\d+)/m.exec(ler(`/proc/${atual}/status`))?.[1])
    }
  } catch {
    // O processo acabou.
  }
  return false
}

const daConversa = (conversa: string) => (pid: number) => descendeDe(pid, conversa, (caminho) => readFileSync(caminho, 'utf8'))

/** Se a chamada desta conversa está gravando, pelo PipeWire; null se não der para perguntar. */
export async function microfoneAberto(conversa: string): Promise<boolean | null> {
  try {
    return entradasDaChamada(JSON.parse(await rodar('pw-dump', [])) as unknown[], daConversa(conversa)).length > 0
  } catch {
    return null
  }
}

/** Se o Claude desta conversa ainda roda; null fora do Linux. */
export async function claudeVivo(conversa: string): Promise<boolean | null> {
  try {
    return readdirSync('/proc').some((pid) => {
      try {
        const comando = /^\d+$/.test(pid) ? readFileSync(`/proc/${pid}/cmdline`, 'utf8') : ''
        return /^[^\0]*claude[^\0]*\0/.test(comando) && comando.includes(conversa)
      } catch {
        return false
      }
    })
  } catch {
    return null
  }
}

/** Toca o arquivo só para a chamada: não sai na caixa de som nem mexe no microfone. */
export async function tocarNaChamada(arquivo: string, copia: string): Promise<void> {
  const nome = `chamada-voz-${copia}`
  const tocador = spawn('pw-play', ['-P', `{ node.name=${nome} node.autoconnect=false }`, arquivo], { stdio: 'ignore' })
  const fim = new Promise<void>((resolve, reject) => {
    tocador.on('error', reject)
    tocador.on('exit', (codigo) => (codigo === 0 ? resolve() : reject(new Error(`pw-play saiu com ${codigo}`))))
  })
  // Quem espera é o fim desta função; sem isto, um erro cedo derrubaria o plugin.
  fim.catch(() => undefined)
  const prazo = setTimeout(() => tocador.kill(), LIMITE_MS)
  try {
    const entradas = entradasDaChamada(JSON.parse(await rodar('pw-dump', [])) as unknown[], daConversa(copia))
    if (entradas.length === 0) {
      throw new Error('não achei o áudio da chamada')
    }
    let saida: string | undefined
    for (let i = 0; !saida && i < TENTATIVAS; i++) {
      saida = (await rodar('pw-link', ['-o'])).split('\n').find((linha) => linha.startsWith(`${nome}:`))
      if (!saida) {
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
    }
    if (!saida) {
      throw new Error('o pw-play não abriu')
    }
    for (const entrada of entradas) {
      await rodar('pw-link', [saida.trim(), String(entrada)])
    }
    await fim
  } finally {
    clearTimeout(prazo)
    tocador.kill()
  }
}
