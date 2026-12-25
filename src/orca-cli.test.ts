import { assert, test } from 'orca/testing'
import { linhasDaResposta } from './orca-cli'

const terminal = (t: object) => JSON.stringify({ ok: true, result: { terminal: t } })

test('devolve as linhas de um terminal vivo', () => {
  assert.deepEqual(linhasDaResposta(terminal({ status: 'running', source: 'screen', tail: ['a', 'b'] })), ['a', 'b'])
})

test('terminal encerrado ou desconhecido é null', () => {
  assert.equal(linhasDaResposta(terminal({ status: 'exited', source: 'screen-unavailable', tail: [] })), null)
  assert.equal(linhasDaResposta(JSON.stringify({ ok: false, error: { code: 'terminal_handle_stale', message: 'x' } })), null)
})

test('qualquer outra falha lança, para não ser lida como chamada encerrada', () => {
  assert.throws(() => linhasDaResposta(JSON.stringify({ ok: false, error: { code: 'runtime_unavailable' } })))
  assert.throws(() => linhasDaResposta(terminal({ status: 'running', source: 'screen-unavailable', tail: [] })))
  assert.throws(() => linhasDaResposta(''))
})
