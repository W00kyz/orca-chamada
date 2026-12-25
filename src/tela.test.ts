import { assert, test } from 'orca/testing'
import { lerPergunta, lerTela } from './tela'

const RODAPE = '  ⏵⏵ auto mode on (shift+tab to cycle) · ← 1 agent'
const tela = (linha: string) => ['❯ /voice call', '  ⎿  Started a call with Claude.', '────', '❯', '────', RODAPE, linha]

test('reconhece cada estado da linha da chamada', () => {
  const fim = ' · ctrl+x m to mute · ctrl+x h to hang up'
  assert.equal(lerTela(tela(`  … Call · connecting…${fim}`)), 'conectando')
  assert.equal(lerTela(tela(`  ✔ Call · listening${fim}`)), 'ouvindo')
  assert.equal(lerTela(tela(`  ✔ Call · speaking${fim}`)), 'falando')
  assert.equal(lerTela(tela('  ◯ Call muted · ctrl+x m to unmute · ctrl+x h to hang up')), 'mudo')
})

test('um estado que o Claude Code venha a criar ainda conta como chamada', () => {
  assert.equal(lerTela(tela('  ✔ Call · pondering · ctrl+x h to hang up')), 'em-chamada')
})

test('linha cortada por terminal estreito ainda vale', () => {
  assert.equal(lerTela(tela('  ✔ Call · listening · ctrl+x m to m')), 'ouvindo')
})

test('texto da conversa não é confundido com a linha da chamada', () => {
  assert.equal(lerTela(['Claude (voice): ✔ Call · listening', ...tela('')]), 'sem-chamada')
  assert.equal(lerTela(['  ✔ Call · listening · ctrl+x m to mute', 'a', 'b', 'c', 'd', 'e', 'f']), 'sem-chamada')
})

test('pergunta de confiança pede a pessoa', () => {
  assert.equal(
    lerTela([' Trust this folder?', ' /home/a', ' ❯ No, exit', '   Yes, I trust this folder', ' enter to confirm · esc to cancel']),
    'confirmar'
  )
})

test('tela vazia ou sem chamada', () => {
  assert.equal(lerTela([]), 'sem-chamada')
  assert.equal(lerTela(tela('')), 'sem-chamada')
})

// Tela real do Claude Code 2.1.358 na pasta pessoal.
const PERGUNTA = [
  '  claude --model haiku',
  '─────────',
  ' Trust this folder?',
  ' /home/ana',
  ' This is your home folder, so Yes lasts for this session only.',
  ' Files here can run code without asking. Learn more',
  ' ❯ No, exit',
  '   Yes, I trust this folder',
  ' enter to confirm · esc to cancel'
]

test('lê a pasta, a validade e a opção marcada na pergunta de confiança', () => {
  assert.deepEqual(lerPergunta(PERGUNTA), { pasta: '/home/ana', soDestaSessao: true, simMarcado: false })
  const marcada = PERGUNTA.map((l) => (l.includes('No, exit') ? '   No, exit' : l.includes('Yes, I') ? ' ❯ Yes, I trust this folder' : l))
  assert.equal(lerPergunta(marcada)?.simMarcado, true)
  assert.equal(lerPergunta(PERGUNTA.filter((l) => !l.includes('home folder')))?.soDestaSessao, false)
})

test('sem a pergunta completa na tela, não há o que responder', () => {
  assert.equal(lerPergunta(['❯']), null)
  assert.equal(lerPergunta([' Trust this folder?', ' /home/ana']), null)
  assert.equal(lerPergunta(PERGUNTA.map((l) => l.replace('/home/ana', 'outra coisa'))), null)
})
