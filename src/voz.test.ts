import { assert, test } from 'orca/testing'
import { descendeDe, entradasDaChamada } from './voz'

const no = (id: number, nome: string, cliente: number, classe = 'Stream/Input/Audio') => ({
  id, type: 'PipeWire:Interface:Node', info: { props: { 'node.name': nome, 'client.id': cliente, 'media.class': classe } }
})
const cliente = (id: number, pid: number) => ({ id, type: 'PipeWire:Interface:Client', info: { props: { 'application.process.id': pid } } })
const porta = (id: number, doNo: number, direction = 'input') => ({ id, type: 'PipeWire:Interface:Port', info: { direction, props: { 'node.id': doNo } } })
const objetos = [cliente(1, 100), cliente(2, 200), no(10, 'a', 1), no(20, 'a', 2), no(21, 'saida', 2, 'Stream/Output/Audio'),
  porta(30, 10), porta(40, 20), porta(41, 20), porta(42, 20, 'output'), porta(43, 21)]

test('acha só as entradas de áudio do processo desta chamada', () => {
  assert.deepEqual(entradasDaChamada(objetos, (pid) => pid === 200), [40, 41])
})

test('sem a gravação da chamada, nada recebe o áudio', () => {
  assert.deepEqual(entradasDaChamada(objetos, () => false), [])
  assert.deepEqual(entradasDaChamada([null, {}, { type: 'x' }], () => true), [])
})

test('reconhece o auxiliar de áudio pelo processo pai', () => {
  const proc: Record<string, string> = {
    '/proc/9/cmdline': 'claude\0--voice-call-helper', '/proc/9/status': 'Name:\tx\nPPid:\t8\n',
    '/proc/8/cmdline': 'claude\0--session-id\0abc', '/proc/8/status': 'PPid:\t1\n'
  }
  const ler = (f: string) => { if (!(f in proc)) throw new Error('ENOENT'); return proc[f]! }
  assert.equal(descendeDe(9, 'abc', ler), true)
  assert.equal(descendeDe(9, 'outra', ler), false)
  assert.equal(descendeDe(77, 'abc', ler), false)
})
