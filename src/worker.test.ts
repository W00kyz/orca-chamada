import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'

const contexto = { workspaceId: 'w1', branch: 'main', displayName: 'Corretor', terminals: [] }

test('liga e desliga pela API do Orca, só com as permissões pedidas', async () => {
  const host = mockHost({
    results: {
      'workspace.readContext': contexto,
      'terminal.create': { terminalId: 'term_x' }
    }
  })
  const worker = await mountWorker(main, { host })
  await worker.command('chamada.alternar')
  const [aberto] = host.callsOf('terminal.create') as { workspaceId: string; command: string }[]
  assert.equal(aberto?.workspaceId, 'w1')
  assert.match(aberto?.command ?? '', /^cd ~ && .*claude --session-id [0-9a-f-]{36} --name 'Chamada global' '\/voice call'$/)
  // term_x não existe no Orca de verdade: o segundo clique vê que a aba sumiu
  await worker.command('chamada.alternar')
  assert.equal(host.callsOf('terminal.create').length, 1)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})
