import { randomUUID } from 'node:crypto'
import type { OrcaWorkerApi } from 'orca/worker'
import { Chamada } from './chamada'
import { conversaExiste } from './conversa'
import { claudeVivo, microfoneAberto, tocarNaChamada } from './voz'
import { lerTelaDoTerminal, teclarNoTerminal } from './orca-cli'

const INTERVALO_MS = 1_000

let relogio: ReturnType<typeof setInterval> | undefined

export default function activate(orca: OrcaWorkerApi): void {
  const { host, storage } = orca
  const chamada = new Chamada({
    foco: async () => {
      const contexto = await host.call('workspace.readContext')
      return contexto?.workspaceId ? { id: contexto.workspaceId } : null
    },
    conversaExiste: (id) => conversaExiste(id),
    abrir: async (workspaceId, title, command) =>
      (await host.call('terminal.create', { workspaceId, title, command })).terminalId,
    fechar: async (terminalId) => void (await host.call('terminal.close', { terminalId })),
    mostrarTerminal: async (terminalId) => void (await host.call('terminal.focus', { terminalId })),
    lerTela: lerTelaDoTerminal,
    teclar: teclarNoTerminal,
    microfoneAberto,
    claudeVivo,
    esperar: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    pedirVoz: async (conversa, aoComecar) => {
      const arquivo = await orca.settings.get('pedidoDeVoz')
      if (typeof arquivo === 'string' && arquivo.trim()) {
        await aoComecar()
        await tocarNaChamada(arquivo.trim(), conversa)
      }
    },
    mostrarBotao: async (botao) => void (await host.call('statusBar.update', { id: 'chamada', ...botao })),
    avisar: async (title, body) => void (await host.call('notifications.show', { title, body })),
    ler: (chave) => storage.get(chave),
    guardar: async (chave, valor) => void (await storage.set(chave, valor)),
    novoId: randomUUID,
    linux: process.platform === 'linux',
    agora: Date.now,
    registrar: (mensagem) => orca.log(mensagem)
  })

  // Só lê a tela enquanto há chamada.
  const acompanhar = () => {
    clearInterval(relogio)
    if (chamada.ativa) {
      relogio = setInterval(() => {
        void chamada.conferir().finally(() => {
          if (!chamada.ativa) {
            clearInterval(relogio)
          }
        })
      }, INTERVALO_MS)
    }
  }

  orca.commands.register('chamada.alternar', async () => {
    await chamada.alternar()
    acompanhar()
  })
  orca.commands.register('chamada.esquecerPastas', () => chamada.esquecerPastas())
  orca.commands.register('chamada.novaConversa', () => chamada.novaConversa())
  void chamada
    .retomar()
    .then(acompanhar)
    .catch((erro: unknown) => orca.log(`não retomei a chamada: ${String(erro)}`))
}

export function deactivate(): void {
  clearInterval(relogio)
}
