import { assert, test } from 'orca/testing'
import { comandoDaChamada, ehId } from './comando'

const ID = '33333333-3333-4333-8333-333333333333'

test('a primeira ligação cria a conversa global, na pasta pessoal', () => {
  assert.equal(comandoDaChamada({ conversa: ID, existe: false }), `cd ~ && claude --session-id ${ID} --name 'Chamada global' '/voice call'`)
})

test('as seguintes continuam a mesma conversa, sem copiar', () => {
  const c = comandoDaChamada({ conversa: ID, existe: true })
  assert.equal(c, `cd ~ && claude --resume ${ID} --name 'Chamada global' '/voice call'`)
  assert.ok(!c.includes('--fork-session'))
})

test('no Linux, dá nome ao áudio da chamada no mixer', () => {
  const c = comandoDaChamada({ conversa: ID, existe: false, linux: true })
  assert.match(c, /^cd ~ && env PIPEWIRE_ALSA='\{ application\.name = "Orca" media\.name = "Chamada com o Claude" [^']*\}' claude --session-id /)
})

test('só um UUID serve de id, porque ele vai para o shell', () => {
  assert.equal(ehId(ID), true)
  for (const ruim of ['x; rm -rf ~', `${ID}; id`, '', null, 3]) assert.equal(ehId(ruim), false)
})
