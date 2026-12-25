import { assert, test } from 'orca/testing'
import { Chamada, type Ambiente, type Botao } from './chamada'

const ID1 = '99999999-9999-4999-8999-000000000001'
const ID2 = '99999999-9999-4999-8999-000000000002'
const fim = ' · ctrl+x m to mute · ctrl+x h to hang up'
const OUVINDO = [`  ✔ Call · listening${fim}`]
const FALANDO = [`  ✔ Call · speaking${fim}`]
const pergunta = (sim: boolean, sessao = true) => [
  ' Trust this folder?',
  ' /home/ana',
  ...(sessao ? [' This is your home folder, so Yes lasts for this session only.'] : []),
  ` ${sim ? ' ' : '❯'} No, exit`,
  ` ${sim ? '❯' : ' '} Yes, I trust this folder`,
  ' enter to confirm · esc to cancel'
]
const CONFIA = pergunta(false)

function montar(extra: Partial<Ambiente> = {}) {
  const log = { abertos: [] as string[], fechados: [] as string[], mostrados: [] as string[], avisos: [] as string[], teclas: [] as string[], botoes: [] as Botao[] }
  const mundo = { tela: [] as string[] | null, agora: 0, guardado: new Map<string, unknown>(), n: 0, gravadas: [] as string[], microfone: false as boolean | null, claude: true as boolean | null }
  const ambiente: Ambiente = {
    foco: async () => ({ id: 'w1' }),
    conversaExiste: async (id) => mundo.gravadas.includes(id),
    abrir: async (_w, _t, comando) => { log.abertos.push(comando); return `term${log.abertos.length}` },
    fechar: async (t) => { log.fechados.push(t) },
    mostrarTerminal: async (t) => { log.mostrados.push(t) },
    lerTela: async () => mundo.tela,
    teclar: async (_t, tecla) => {
      log.teclas.push(tecla)
      // o Claude Code tira a linha da chamada quando ela é desligada
      if (tecla === 'desligar' && mundo.tela) { mundo.tela = ['❯']; if (mundo.microfone) mundo.microfone = false }
    },
    microfoneAberto: async () => mundo.microfone,
    claudeVivo: async () => mundo.claude,
    esperar: async () => {},
    pedirVoz: async () => {},
    mostrarBotao: async (b) => { log.botoes.push(b) },
    avisar: async (titulo) => { log.avisos.push(titulo) },
    ler: async (k) => mundo.guardado.get(k) ?? null,
    guardar: async (k, v) => { mundo.guardado.set(k, v) },
    novoId: () => `99999999-9999-4999-8999-${String(++mundo.n).padStart(12, '0')}`,
    linux: false,
    agora: () => mundo.agora,
    registrar: () => {},
    ...extra
  }
  const c = new Chamada(ambiente)
  return { c, log, mundo, ambiente, botao: () => log.botoes.at(-1)?.text }
}

test('liga, acompanha o estado e desliga', async () => {
  const { c, log, mundo, botao } = montar()
  await c.alternar()
  assert.equal(botao(), '📞 Ligando…')
  assert.equal(c.ativa, true)
  mundo.tela = OUVINDO; await c.conferir()
  assert.equal(botao(), '🎙️ Ouvindo')
  mundo.tela = FALANDO; await c.conferir()
  assert.equal(botao(), '🔊 Falando')
  await c.alternar()
  assert.deepEqual(log.teclas, ['desligar'])
  assert.deepEqual(log.fechados, [])
  assert.equal(c.ativa, false)
  assert.equal(botao(), '📞 Ligar')
})

test('clique duplo não abre duas chamadas', async () => {
  const { c, log } = montar()
  await Promise.all([c.alternar(), c.alternar()])
  assert.equal(log.abertos.length, 1)
  assert.equal(log.fechados.length, 0)
})

test('clicar com outro espaço em foco desliga a chamada ativa', async () => {
  const { c, log, mundo, ambiente } = montar()
  await c.alternar(); mundo.tela = OUVINDO; await c.conferir()
  ambiente.foco = async () => ({ id: 'w2' })
  await c.alternar()
  assert.deepEqual(log.teclas, ['desligar'])
  assert.equal(log.abertos.length, 1)
})

test('se a ligação não cair, não finge que desligou', async () => {
  const { c, log, mundo, botao } = montar({ teclar: async () => {} })
  await c.alternar()
  mundo.tela = OUVINDO; await c.conferir()
  await c.alternar()
  assert.equal(c.ativa, true)
  assert.equal(botao(), '🎙️ Ouvindo')
  assert.deepEqual(log.avisos, ['Não consegui desligar a chamada'])
  assert.deepEqual(log.mostrados, ['term1'])
  assert.deepEqual(log.fechados, [])
})

test('com o microfone ainda aberto, a tela limpa não basta', async () => {
  const { c, log, mundo } = montar({ microfoneAberto: async () => true })
  await c.alternar()
  mundo.tela = OUVINDO; await c.conferir()
  await c.alternar()
  assert.equal(c.ativa, true)
  assert.deepEqual(log.avisos, ['Não consegui desligar a chamada'])
})

test('desistir enquanto liga fecha a aba recém-aberta, para o microfone não abrir depois', async () => {
  const { c, log } = montar()
  await c.alternar()
  await c.alternar()
  assert.deepEqual(log.fechados, ['term1'])
  assert.equal(c.ativa, false)
})

test('desistir enquanto religa não fecha a aba com trabalho nem finge que desligou', async () => {
  const { c, log, mundo } = montar()
  await c.alternar(); mundo.tela = OUVINDO; await c.conferir(); await c.alternar()
  await c.alternar(); await c.alternar()
  assert.deepEqual(log.fechados, [])
  assert.equal(c.ativa, true)
  assert.deepEqual(log.avisos, ['Não consegui desligar a chamada'])
})

test('com uma pergunta cobrindo a tela, só o microfone fechado prova que desligou', async () => {
  for (const [microfone, ativa] of [[null, true], [false, false]] as const) {
    const { c, mundo } = montar()
    await c.alternar(); mundo.tela = OUVINDO; await c.conferir()
    mundo.tela = ['Do you want to proceed?']; mundo.microfone = microfone
    await c.alternar()
    assert.equal(c.ativa, ativa)
  }
})

test('desligar com a aba já fechada conta como desligada', async () => {
  const { c, log, mundo } = montar()
  await c.alternar()
  mundo.tela = null
  await c.alternar()
  assert.equal(c.ativa, false)
  assert.deepEqual(log.avisos, [])
})

test('a próxima ligação volta para a aba onde o Claude continua trabalhando', async () => {
  const { c, log, mundo, botao } = montar()
  await c.alternar(); mundo.tela = OUVINDO; await c.conferir(); await c.alternar()
  await c.alternar()
  assert.equal(log.abertos.length, 1)
  assert.deepEqual(log.teclas, ['desligar', 'ligar', 'enter'])
  assert.equal(botao(), '📞 Ligando…')
  assert.deepEqual(log.fechados, [])
})

test('se o Claude saiu, fecha a aba vazia e abre outra', async () => {
  const { c, log, mundo } = montar()
  await c.alternar(); mundo.tela = OUVINDO; await c.conferir(); await c.alternar()
  mundo.claude = false
  await c.alternar()
  assert.deepEqual(log.fechados, ['term1'])
  assert.equal(log.abertos.length, 2)
})

test('conversa nova não mexe na aba da anterior', async () => {
  const { c, log, mundo } = montar()
  await c.alternar(); mundo.tela = OUVINDO; await c.conferir(); await c.alternar()
  await c.novaConversa(); await c.alternar()
  assert.equal(log.abertos.length, 2)
  assert.deepEqual(log.fechados, [])
})

test('ligação que cai sozinha volta para Ligar, sem fechar nem tomar a tela', async () => {
  const { c, log, mundo, botao } = montar()
  mundo.microfone = true
  await c.alternar(); mundo.tela = OUVINDO; await c.conferir()
  mundo.tela = ['Call ended after a long silence.', '❯']; mundo.microfone = false
  for (let i = 0; i < 3; i++) await c.conferir()
  assert.equal(c.ativa, false)
  assert.equal(botao(), '📞 Ligar')
  assert.deepEqual([log.avisos, log.mostrados, log.fechados], [['A chamada terminou'], [], []])
})

test('aba fechada pela pessoa encerra a chamada', async () => {
  const { c, mundo, botao } = montar()
  await c.alternar()
  mundo.tela = OUVINDO; await c.conferir()
  mundo.tela = null; await c.conferir()
  assert.equal(c.ativa, false)
  assert.equal(botao(), '📞 Ligar')
})

test('sem a linha da chamada, o botão avisa mas nunca diz que desligou', async () => {
  const { c, log, mundo, botao } = montar()
  mundo.microfone = null
  await c.alternar()
  mundo.tela = OUVINDO; await c.conferir()
  mundo.tela = ['❯']; await c.conferir(); await c.conferir()
  assert.equal(botao(), '🎙️ Ouvindo')
  for (let i = 0; i < 5; i++) await c.conferir()
  assert.equal(c.ativa, true)
  assert.equal(botao(), '⚠️ Veja a aba da chamada')
  assert.deepEqual(log.avisos, ['Veja a aba da chamada'])
  assert.deepEqual(log.mostrados, ['term1'])
  mundo.tela = OUVINDO; await c.conferir()
  assert.equal(botao(), '🎙️ Ouvindo')
  mundo.tela = ['❯']; for (let i = 0; i < 3; i++) await c.conferir()
  assert.equal(log.avisos.length, 2)
  await c.alternar()
  assert.equal(c.ativa, true)
  mundo.microfone = false
  await c.alternar()
  assert.equal(c.ativa, false)
  assert.equal(botao(), '📞 Ligar')
  assert.deepEqual(log.fechados, [])
})

test('pergunta de confiança mostra o terminal uma vez e espera sem prazo', async () => {
  const { c, log, mundo, botao } = montar()
  await c.alternar()
  mundo.tela = CONFIA; await c.conferir(); await c.conferir()
  assert.equal(botao(), '⚠️ Confirme no terminal')
  assert.deepEqual(log.mostrados, ['term1'])
  mundo.agora = 600_000; await c.conferir()
  assert.equal(c.ativa, true)
  mundo.tela = OUVINDO; await c.conferir()
  assert.equal(botao(), '🎙️ Ouvindo')
})

test('se a chamada demorar, mostra o terminal e segue no controle', async () => {
  const { c, log, mundo, botao } = montar()
  await c.alternar()
  mundo.tela = ['Voice calls need a Claude.ai account. Run /login.']
  mundo.agora = 29_000; await c.conferir()
  assert.deepEqual(log.avisos, [])
  mundo.agora = 31_000; await c.conferir(); await c.conferir()
  assert.equal(c.ativa, true)
  assert.equal(botao(), '⚠️ Veja a aba da chamada')
  assert.deepEqual(log.mostrados, ['term1'])
  assert.deepEqual(log.avisos, ['Veja a aba da chamada'])
  mundo.tela = OUVINDO; await c.conferir()
  assert.equal(botao(), '🎙️ Ouvindo')
})

test('sem conseguir ler a tela, a chamada continua desligável', async () => {
  const { c, log, mundo, botao } = montar({ lerTela: async () => { throw new Error('sem orca') } })
  await c.alternar()
  await c.conferir()
  assert.equal(botao(), '📞 Em chamada')
  mundo.microfone = false
  await c.alternar()
  assert.deepEqual(log.teclas, ['desligar'])
  assert.equal(c.ativa, false)
})

test('sem espaço de trabalho em foco, explica', async () => {
  const { c, log } = montar({ foco: async () => null })
  await c.alternar()
  assert.equal(c.ativa, false)
  assert.deepEqual(log.avisos, ['Abra um espaço de trabalho para ligar'])
})

test('erro ao abrir volta ao estado inicial', async () => {
  const { c, log, botao } = montar({ abrir: async () => { throw new Error('x') } })
  await c.alternar()
  assert.equal(c.ativa, false)
  assert.equal(botao(), '📞 Ligar')
  assert.deepEqual(log.avisos, ['Não consegui abrir a chamada'])
})

test('toda ligação continua a mesma conversa, em qualquer espaço de trabalho', async () => {
  const { c, mundo, ambiente, log } = montar()
  await c.alternar(); await c.alternar()
  assert.ok(log.abertos[0]?.includes(`--session-id ${ID1} `))
  mundo.gravadas.push(ID1); mundo.tela = null
  ambiente.foco = async () => ({ id: 'w2' })
  await c.alternar()
  assert.ok(log.abertos[1]?.includes(`--resume ${ID1} `))
  assert.ok(!log.abertos[1]?.includes('--fork-session'))
  assert.equal(mundo.n, 1)
})

test('se a conversa guardada foi apagada, recria com o mesmo id', async () => {
  const { c, mundo, log } = montar()
  mundo.guardado.set('conversa', ID2)
  await c.alternar()
  assert.ok(log.abertos[0]?.includes(`--session-id ${ID2} `))
})

test('um id estragado no armazenamento não chega ao shell', async () => {
  const { c, mundo, log } = montar()
  mundo.guardado.set('conversa', 'x; rm -rf ~')
  await c.alternar()
  assert.ok(log.abertos[0]?.includes(`--session-id ${ID1} `))
})

test('começar do zero vale para a próxima ligação', async () => {
  const { c, mundo, log } = montar()
  await c.alternar(); await c.alternar()
  mundo.gravadas.push(ID1)
  await c.novaConversa()
  await c.alternar()
  assert.ok(log.abertos[1]?.includes(`--session-id ${ID2} `))
})

test('depois de o plugin reiniciar, a chamada continua sob controle', async () => {
  const antes = montar()
  await antes.c.alternar()
  antes.mundo.tela = OUVINDO
  const depois = new Chamada(antes.ambiente)
  await depois.retomar()
  assert.equal(depois.ativa, true)
  assert.equal(antes.botao(), '🎙️ Ouvindo')
  await depois.alternar()
  assert.deepEqual(antes.log.teclas, ['desligar'])
  assert.equal(depois.ativa, false)
  const limpo = new Chamada(antes.ambiente)
  await limpo.retomar()
  assert.equal(limpo.ativa, false)
})

/** Uma primeira chamada em que a pessoa responde "sim" no terminal. */
async function comPastaConfiada() {
  const m = montar()
  await m.c.alternar()
  m.mundo.tela = CONFIA; await m.c.conferir()
  m.mundo.tela = OUVINDO; await m.c.conferir()
  // a pessoa fecha a aba, então a próxima ligação abre outra
  m.mundo.tela = null; await m.c.conferir()
  m.log.mostrados.length = 0
  return m
}

test('na primeira vez quem responde é a pessoa', async () => {
  const { c, log, mundo } = montar()
  await c.alternar()
  mundo.tela = CONFIA; await c.conferir(); await c.conferir()
  assert.deepEqual(log.teclas, [])
  assert.deepEqual(log.mostrados, ['term1'])
})

test('depois do sim da pessoa, repete a resposta sem abrir a aba', async () => {
  const { c, log, mundo, botao } = await comPastaConfiada()
  await c.alternar()
  mundo.tela = pergunta(false); await c.conferir()
  assert.deepEqual(log.teclas, ['baixo'])
  mundo.tela = pergunta(true); await c.conferir()
  assert.deepEqual(log.teclas, ['baixo', 'enter'])
  assert.equal(botao(), '📞 Ligando…')
  assert.deepEqual(log.mostrados, [])
  mundo.tela = OUVINDO; await c.conferir()
  assert.equal(botao(), '🎙️ Ouvindo')
})

test('se a pessoa não confirmou, nada é lembrado', async () => {
  const { c, log, mundo } = montar()
  await c.alternar()
  mundo.tela = CONFIA; await c.conferir()
  mundo.tela = null; await c.conferir()
  await c.alternar()
  mundo.tela = CONFIA; await c.conferir()
  assert.deepEqual(log.teclas, [])
})

test('o sim vale só para a mesma pasta e só para a pergunta que o Claude não memoriza', async () => {
  for (const tela of [CONFIA.map((l) => l.replace('/home/ana', '/home/ana/outra')), pergunta(false, false)]) {
    const { c, log, mundo } = await comPastaConfiada()
    await c.alternar()
    mundo.tela = tela; await c.conferir()
    assert.deepEqual(log.teclas, [])
    assert.deepEqual(log.mostrados, ['term2'])
  }
})

test('uma confirmação que o Claude memoriza não entra na lista', async () => {
  const { c, mundo } = montar()
  await c.alternar()
  mundo.tela = pergunta(false, false); await c.conferir()
  mundo.tela = OUVINDO; await c.conferir()
  assert.equal(mundo.guardado.get('pastas') ?? null, null)
})

test('se a resposta não fizer efeito, para e chama a pessoa', async () => {
  const { c, log, mundo } = await comPastaConfiada()
  await c.alternar()
  mundo.tela = pergunta(false)
  for (let i = 0; i < 12; i++) await c.conferir()
  assert.ok(log.teclas.length <= 6, String(log.teclas.length))
  assert.deepEqual(log.mostrados, ['term2'])
})

test('esquecer as pastas volta a perguntar', async () => {
  const { c, log, mundo } = await comPastaConfiada()
  await c.esquecerPastas()
  await c.alternar()
  mundo.tela = CONFIA; await c.conferir()
  assert.deepEqual(log.teclas, [])
  assert.deepEqual(log.mostrados, ['term2'])
})

const COPIA = '99999999-9999-4999-8999-000000000001'

test('pede a voz uma vez, quando a chamada conecta', async () => {
  const pedidos: string[] = []
  const { c, log, mundo } = montar({ pedirVoz: async (copia, aoComecar) => { await aoComecar(); pedidos.push(copia) } })
  await c.alternar()
  mundo.tela = [`  … Call · connecting…${fim}`]; await c.conferir()
  assert.deepEqual(pedidos, [])
  mundo.tela = OUVINDO; await c.conferir(); await c.conferir()
  mundo.tela = FALANDO; await c.conferir()
  mundo.tela = OUVINDO; await c.conferir()
  assert.deepEqual(pedidos, [COPIA])
  assert.ok(log.botoes.some((b) => b.text === '⏳ Pedindo a voz…'))
})

test('se a ligação reconectar, pede a voz de novo', async () => {
  let n = 0
  const { c, mundo } = montar({ pedirVoz: async () => { n++ } })
  await c.alternar()
  mundo.tela = OUVINDO; await c.conferir()
  mundo.tela = [`  … Call · connecting…${fim}`]; await c.conferir()
  mundo.tela = OUVINDO; await c.conferir()
  assert.equal(n, 2)
})

test('falha ao pedir a voz não atrapalha a chamada', async () => {
  const { c, mundo, botao } = montar({ pedirVoz: async () => { throw new Error('sem pw-play') } })
  await c.alternar()
  mundo.tela = OUVINDO; await c.conferir()
  assert.equal(c.ativa, true)
  assert.equal(botao(), '🎙️ Ouvindo')
})

test('desligar durante o pedido deixa o botão em Ligar', async () => {
  let soltar = () => {}
  const { c, mundo, botao } = montar({ pedirVoz: () => new Promise<void>((r) => { soltar = r }) })
  await c.alternar()
  mundo.tela = OUVINDO
  const leitura = c.conferir()
  await new Promise((r) => setTimeout(r, 5))
  await c.alternar()
  soltar(); await leitura
  assert.equal(c.ativa, false)
  assert.equal(botao(), '📞 Ligar')
})

test('sem voz configurada, o botão não fala em voz', async () => {
  const { c, log, mundo } = montar()
  await c.alternar()
  mundo.tela = OUVINDO; await c.conferir()
  assert.ok(!log.botoes.some((b) => b.text.includes('voz')))
})
