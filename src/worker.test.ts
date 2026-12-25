import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'

const A = '11111111-1111-4111-8111-111111111111'
const contexto = { workspaceId: 'w1', branch: 'main', displayName: 'Corretor', terminals: [] }
const sessao = { sessionId: A, agent: 'claude', title: 'Corretor', workspaceId: 'w1', hostId: 'local', branch: null, createdAt: 1, updatedAt: 1, messageCount: 2, totalTokens: 0, running: true }

test('liga e desliga pela API do Orca, só com as permissões pedidas', async () => {
  const host = mockHost({
    results: {
      'workspace.readContext': contexto,
      'agent.listSessions': { sessions: [sessao], truncated: false },
      'terminal.create': { terminalId: 'term_x' },
      'terminal.close': { closed: true }
    }
  })
  const worker = await mountWorker(main, { host })
  await worker.emit('workspace.changed', { context: contexto })
  await worker.command('chamada.alternar')
  const [aberto] = host.callsOf('terminal.create') as { workspaceId: string; command: string }[]
  assert.equal(aberto?.workspaceId, 'w1')
  assert.match(aberto?.command ?? '', new RegExp(`^claude --resume ${A} --fork-session .*'/voice call'$`))
  await worker.command('chamada.alternar')
  assert.deepEqual(host.callsOf('terminal.close'), [{ terminalId: 'term_x' }])
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})
