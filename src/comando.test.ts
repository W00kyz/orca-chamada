import { assert, test } from 'orca/testing'
import { comandoDaChamada, escolherConversa, type Conversa } from './comando'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const NOVA = '33333333-3333-4333-8333-333333333333'
const conversa = (c: Partial<Conversa>): Conversa => ({ sessionId: A, agent: 'claude', title: 't', updatedAt: 1, running: false, ...c })

test('a conversa aberta vence uma mais recente que está fechada', () => {
  const r = escolherConversa([conversa({ sessionId: B, updatedAt: 9 }), conversa({ running: true })], [])
  assert.equal(r?.sessionId, A)
})

test('entre iguais, vence a mais recente', () => {
  const r = escolherConversa([conversa({ running: true }), conversa({ sessionId: B, updatedAt: 9, running: true })], [])
  assert.equal(r?.sessionId, B)
})

test('ignora outros agentes, cópias de chamadas e ids estranhos', () => {
  assert.equal(escolherConversa([conversa({ agent: 'codex' })], []), null)
  assert.equal(escolherConversa([conversa({})], [A]), null)
  assert.equal(escolherConversa([conversa({ sessionId: 'x; rm -rf ~' })], []), null)
})

test('copia a conversa e já liga', () => {
  assert.equal(
    comandoDaChamada({ origem: conversa({ title: 'Corretor' }), copia: NOVA }),
    `claude --resume ${A} --fork-session --session-id ${NOVA} --name 'Chamada Corretor' '/voice call'`
  )
})

test('sem conversa, começa uma nova', () => {
  assert.equal(comandoDaChamada({ origem: null, copia: NOVA }), `claude --session-id ${NOVA} --name 'Chamada' '/voice call'`)
})

test('o título do chat não consegue injetar comandos', () => {
  const c = comandoDaChamada({ origem: conversa({ title: "oi'; touch /tmp/x; $(id) `id`\n\\ ação…" }), copia: NOVA })
  assert.ok(c.includes("--name 'Chamada oi touch tmpx id id ação' "), c)
  assert.equal(c.split("'").length, 5)
})

test('título longo é cortado', () => {
  const c = comandoDaChamada({ origem: conversa({ title: 'a'.repeat(300) }), copia: NOVA })
  assert.ok(c.length < 260, String(c.length))
})

test('no Linux, dá nome ao áudio da chamada no mixer', () => {
  const c = comandoDaChamada({ origem: null, copia: NOVA, linux: true })
  assert.match(c, /^env PIPEWIRE_ALSA='\{ application\.name = "Orca" media\.name = "Chamada com o Claude" [^']*\}' claude --session-id /)
})
