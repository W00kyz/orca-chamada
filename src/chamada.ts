import { comandoDaChamada, ehId } from './comando'
import { lerPergunta, lerTela, type EstadoDaTela } from './tela'

export type Botao = { text: string; tone: 'neutral' | 'accent' | 'success' | 'warning'; tooltip: string }

export type Tecla = 'baixo' | 'enter' | 'ligar' | 'desligar'

/** Tudo o que a chamada usa de fora, para os testes trocarem. */
export type Ambiente = {
  foco: () => Promise<{ id: string } | null>
  conversaExiste: (id: string) => Promise<boolean>
  abrir: (espacoId: string, titulo: string, comando: string) => Promise<string>
  fechar: (terminalId: string) => Promise<void>
  mostrarTerminal: (terminalId: string) => Promise<void>
  /** As linhas da tela; null quando o terminal não existe mais. Lança se não der para saber. */
  lerTela: (terminalId: string) => Promise<string[] | null>
  teclar: (terminalId: string, tecla: Tecla) => Promise<void>
  /** Se o processo da chamada está gravando; null quando não dá para saber. */
  microfoneAberto: (conversa: string) => Promise<boolean | null>
  /** Se o Claude desta conversa ainda roda; null quando não dá para saber. */
  claudeVivo: (conversa: string) => Promise<boolean | null>
  esperar: (ms: number) => Promise<void>
  /** Pede a voz preferida na chamada desta conversa; chama `aoComecar` só se houver o que pedir. */
  pedirVoz: (conversa: string, aoComecar: () => Promise<void>) => Promise<void>
  mostrarBotao: (botao: Botao) => Promise<void>
  avisar: (titulo: string, texto: string) => Promise<void>
  ler: (chave: string) => Promise<unknown>
  guardar: (chave: string, valor: string | string[] | null) => Promise<void>
  novoId: () => string
  linux: boolean
  agora: () => number
  registrar: (mensagem: string) => void
}

type Ativa = {
  terminalId: string
  /** Início da espera pela chamada; recomeça depois de uma pergunta à pessoa. */
  desde: number
  conectou: boolean
  /** A aba nasceu com esta ligação: até conectar, não há trabalho nela. */
  recemAberta: boolean
  /** Leituras seguidas sem a linha da chamada. */
  faltas: number
  /** Já mostrou o terminal pelo problema atual. */
  chamouAtencao: boolean
  /** Pasta em que a pessoa está decidindo se confia. */
  pastaPerguntada: string | null
  /** Teclas já enviadas para repetir o "sim" da pessoa. */
  teclas: number
  /** Conversa à qual ainda falta pedir a voz; a cada conexão a voz volta ao padrão. */
  conversa: string | null
  faltaVoz: boolean
}

const TITULO_DA_ABA = '📞 Chamada'
const PRAZO_PARA_ABRIR_MS = 30_000
// Uma leitura pode pegar a tela no meio de um redesenho.
const FALTAS_PARA_AVISAR = 3
const LEITURAS_AO_DESLIGAR = 12
const ENTRE_LEITURAS_MS = 250
const PASTAS_LEMBRADAS = 50
// Bastam duas; a folga cobre uma leitura atrasada da tela.
const TECLAS_MAXIMAS = 6

const DESLIGAR = 'Clique para desligar. Para o mudo, use ctrl+x m na aba da chamada.'
const BOTOES: Record<Exclude<EstadoDaTela, 'sem-chamada'>, Botao> = {
  conectando: { text: '📞 Ligando…', tone: 'accent', tooltip: DESLIGAR },
  ouvindo: { text: '🎙️ Ouvindo', tone: 'success', tooltip: DESLIGAR },
  falando: { text: '🔊 Falando', tone: 'accent', tooltip: DESLIGAR },
  mudo: { text: '🔇 No mudo', tone: 'warning', tooltip: DESLIGAR },
  'em-chamada': { text: '📞 Em chamada', tone: 'success', tooltip: DESLIGAR },
  confirmar: { text: '⚠️ Confirme no terminal', tone: 'warning', tooltip: 'O Claude espera sua resposta na aba da chamada. Clique para cancelar.' }
}
const PEDINDO_VOZ: Botao = { text: '⏳ Pedindo a voz…', tone: 'accent', tooltip: DESLIGAR }
const SEM_LINHA: Botao = {
  text: '⚠️ Veja a aba da chamada',
  tone: 'warning',
  tooltip: 'A chamada pode ter terminado ou esperar uma resposta sua. Clique para desligar.'
}

export class Chamada {
  private atual: Ativa | null = null
  private ocupada = false
  private conferindo = false

  constructor(private readonly amb: Ambiente) {}

  get ativa(): boolean {
    return this.atual !== null
  }

  /** O clique no botão. Cliques durante uma troca são ignorados. */
  async alternar(): Promise<void> {
    if (this.ocupada) {
      return
    }
    this.ocupada = true
    try {
      await (this.atual ? this.desligar(this.atual) : this.ligar())
    } finally {
      this.ocupada = false
    }
  }

  /** Volta a acompanhar uma chamada aberta antes de o plugin reiniciar. */
  async retomar(): Promise<void> {
    const terminalId = await this.amb.ler('chamada')
    if (typeof terminalId !== 'string') {
      return
    }
    const conversa = await this.amb.ler('chamadaConversa')
    this.atual = this.nova(terminalId, ehId(conversa) ? conversa : null)
    await this.conferir()
  }

  /** Uma leitura da tela da chamada. */
  async conferir(): Promise<void> {
    const ativa = this.atual
    if (!ativa || this.conferindo) {
      return
    }
    this.conferindo = true
    try {
      const linhas = await this.amb.lerTela(ativa.terminalId)
      if (this.atual === ativa) {
        await (linhas === null ? this.encerrar() : this.aplicar(ativa, linhas))
      }
    } catch (erro) {
      this.amb.registrar(`não li a tela da chamada: ${String(erro)}`)
      if (this.atual === ativa) {
        await this.amb.mostrarBotao(BOTOES['em-chamada'])
      }
    } finally {
      this.conferindo = false
    }
  }

  private async ligar(): Promise<void> {
    const foco = await this.amb.foco()
    if (!foco) {
      await this.amb.avisar('Abra um espaço de trabalho para ligar', 'A aba da chamada abre no espaço que está em foco.')
      return
    }
    await this.amb.mostrarBotao(BOTOES.conectando)
    try {
      const conversa = await this.conversa()
      const antiga = await this.religar(conversa)
      const terminalId = antiga ?? (await this.abrir(foco.id, conversa))
      this.atual = this.nova(terminalId, conversa, antiga === null)
      await this.amb.guardar('chamadaConversa', conversa)
      await this.amb.guardar('chamada', terminalId)
    } catch (erro) {
      this.amb.registrar(`não abri a chamada: ${String(erro)}`)
      if (!this.atual) {
        await this.mostrarParado()
        await this.amb.avisar('Não consegui abrir a chamada', String(erro))
      }
    }
  }

  private async abrir(espacoId: string, conversa: string): Promise<string> {
    const existe = await this.amb.conversaExiste(conversa)
    const terminalId = await this.amb.abrir(espacoId, TITULO_DA_ABA, comandoDaChamada({ conversa, existe, linux: this.amb.linux }))
    await this.amb.guardar('aba', [terminalId, conversa])
    return terminalId
  }

  /** Volta à aba em que o Claude desta conversa continua aberto, talvez trabalhando. */
  private async religar(conversa: string): Promise<string | null> {
    const aba = await this.amb.ler('aba')
    if (!Array.isArray(aba) || typeof aba[0] !== 'string' || aba[1] !== conversa) {
      return null
    }
    const terminalId = aba[0]
    if ((await this.amb.lerTela(terminalId)) === null) {
      return null
    }
    if ((await this.amb.claudeVivo(conversa)) === false) {
      await this.amb.fechar(terminalId).catch(() => undefined)
      return null
    }
    await this.amb.teclar(terminalId, 'ligar')
    await this.amb.teclar(terminalId, 'enter')
    return terminalId
  }

  /** Encerra só a ligação. O terminal fica, porque o Claude pode estar no meio de um trabalho. */
  private async desligar(ativa: Ativa): Promise<void> {
    if (await this.desligou(ativa).catch((erro: unknown) => (this.amb.registrar(`não desliguei a chamada: ${String(erro)}`), false))) {
      await this.encerrar()
      return
    }
    await this.amb.avisar('Não consegui desligar a chamada', `Na aba "${TITULO_DA_ABA}", aperte ctrl+x e depois h. O microfone pode estar aberto.`)
    await this.amb.mostrarTerminal(ativa.terminalId).catch(() => undefined)
  }

  private async desligou(ativa: Ativa): Promise<boolean> {
    // undefined: não deu para ler a tela, e aí só o microfone responde
    const ler = () => this.amb.lerTela(ativa.terminalId).catch(() => undefined)
    const antes = await ler()
    if (antes === null) {
      return true
    }
    const via = antes !== undefined && lerTela(antes) !== 'sem-chamada'
    // Sem ligação ainda, ctrl+x h não faz nada e o microfone abriria logo depois.
    if (antes && !via && !ativa.conectou && ativa.recemAberta) {
      await this.amb.fechar(ativa.terminalId)
      return true
    }
    await this.amb.teclar(ativa.terminalId, 'desligar')
    for (let i = 0; i < LEITURAS_AO_DESLIGAR; i++) {
      await this.amb.esperar(ENTRE_LEITURAS_MS)
      const linhas = await ler()
      if (linhas === null) {
        return true
      }
      if (linhas && lerTela(linhas) !== 'sem-chamada') {
        continue
      }
      // Uma pergunta também esconde a linha: sem tê-la visto antes, só o microfone fechado prova.
      const microfone = await this.microfone(ativa)
      if ((microfone === false && (via || ativa.conectou || (!antes && i === LEITURAS_AO_DESLIGAR - 1))) || (microfone === null && via && linhas)) {
        return true
      }
    }
    return false
  }

  private async microfone(ativa: Ativa): Promise<boolean | null> {
    return ativa.conversa ? this.amb.microfoneAberto(ativa.conversa).catch(() => null) : null
  }

  private async aplicar(ativa: Ativa, linhas: string[]): Promise<void> {
    const estado = lerTela(linhas)
    if (estado === 'sem-chamada') {
      await this.semLinha(ativa)
      return
    }
    ativa.faltas = 0
    if (estado === 'confirmar') {
      ativa.desde = this.amb.agora()
      if (await this.repetirSim(ativa, linhas)) {
        return
      }
      await this.chamarAtencao(ativa)
    } else {
      await this.lembrarSim(ativa)
      ativa.conectou = true
      ativa.chamouAtencao = false
      if (estado === 'conectando') {
        ativa.faltaVoz = true
      } else if (estado === 'ouvindo') {
        await this.pedirVoz(ativa)
        if (this.atual !== ativa) {
          return
        }
      }
    }
    await this.amb.mostrarBotao(BOTOES[estado])
  }

  private async pedirVoz(ativa: Ativa): Promise<void> {
    if (!ativa.faltaVoz || !ativa.conversa) {
      return
    }
    ativa.faltaVoz = false
    await this.amb.pedirVoz(ativa.conversa, () => this.amb.mostrarBotao(PEDINDO_VOZ)).catch((erro: unknown) => this.amb.registrar(`não pedi a voz: ${String(erro)}`))
  }

  /**
   * Responde à pergunta de confiança no lugar da pessoa, só se ela já disse "sim" para esta mesma
   * pasta e o Claude Code não guarda essa resposta. Uma tecla por leitura: o enter só vai depois
   * de ver o "sim" marcado na tela.
   */
  private async repetirSim(ativa: Ativa, linhas: string[]): Promise<boolean> {
    const pergunta = lerPergunta(linhas)
    if (!pergunta?.soDestaSessao) {
      return false
    }
    const confiada = (await this.pastas()).includes(pergunta.pasta)
    if (!confiada || ativa.teclas >= TECLAS_MAXIMAS) {
      ativa.pastaPerguntada = pergunta.pasta
      return false
    }
    ativa.teclas += 1
    await this.amb.teclar(ativa.terminalId, pergunta.simMarcado ? 'enter' : 'baixo')
    return true
  }

  // A chamada abriu depois da pergunta: a pessoa respondeu "sim".
  private async lembrarSim(ativa: Ativa): Promise<void> {
    const pasta = ativa.pastaPerguntada
    if (!pasta) {
      return
    }
    ativa.pastaPerguntada = null
    const outras = (await this.pastas()).filter((outra) => outra !== pasta)
    await this.amb.guardar('pastas', [...outras, pasta].slice(-PASTAS_LEMBRADAS))
  }

  /** As pastas em que a pessoa já disse "sim". */
  private async pastas(): Promise<string[]> {
    const guardadas = await this.amb.ler('pastas')
    return Array.isArray(guardadas) ? guardadas.filter((pasta) => typeof pasta === 'string') : []
  }

  async esquecerPastas(): Promise<void> {
    await this.amb.guardar('pastas', null)
    await this.amb.avisar('Pastas esquecidas', 'Na próxima chamada, o Claude volta a perguntar se você confia na pasta.')
  }

  // A linha some quando a chamada acaba, mas também quando uma pergunta cobre a tela. Como o
  // microfone pode estar aberto, ela só é dada por encerrada com o microfone fechado ou o terminal extinto.
  private async semLinha(ativa: Ativa): Promise<void> {
    ativa.faltas += 1
    const normal = ativa.conectou
      ? ativa.faltas < FALTAS_PARA_AVISAR
      : this.amb.agora() - ativa.desde <= PRAZO_PARA_ABRIR_MS
    if (normal) {
      return
    }
    if (ativa.conectou && (await this.microfone(ativa)) === false) {
      await this.encerrar()
      await this.amb.avisar('A chamada terminou', 'O Claude continua aberto na aba. Clique em Ligar para voltar à mesma conversa.')
      return
    }
    await this.amb.mostrarBotao(SEM_LINHA)
    if (!ativa.chamouAtencao) {
      await this.chamarAtencao(ativa)
      await this.amb.avisar('Veja a aba da chamada', 'Ela pode ter terminado ou esperar uma resposta sua.')
    }
  }

  private async chamarAtencao(ativa: Ativa): Promise<void> {
    if (!ativa.chamouAtencao) {
      ativa.chamouAtencao = true
      await this.amb.mostrarTerminal(ativa.terminalId).catch(() => undefined)
    }
  }

  private nova(terminalId: string, conversa: string | null = null, recemAberta = false): Ativa {
    return {
      terminalId,
      desde: this.amb.agora(),
      conectou: false,
      recemAberta,
      faltas: 0,
      chamouAtencao: false,
      pastaPerguntada: null,
      teclas: 0,
      conversa,
      faltaVoz: true
    }
  }

  private async encerrar(): Promise<void> {
    this.atual = null
    await this.amb.guardar('chamada', null)
    await this.mostrarParado()
  }

  /** A conversa global: a mesma em todas as ligações. */
  private async conversa(): Promise<string> {
    const guardada = await this.amb.ler('conversa')
    if (ehId(guardada)) {
      return guardada
    }
    const nova = this.amb.novoId()
    await this.amb.guardar('conversa', nova)
    return nova
  }

  async novaConversa(): Promise<void> {
    await this.amb.guardar('conversa', null)
    await this.amb.avisar('Conversa nova', 'A próxima ligação começa do zero. A conversa anterior continua no histórico do Claude.')
  }

  private mostrarParado(): Promise<void> {
    return this.amb.mostrarBotao({ text: '📞 Ligar', tone: 'neutral', tooltip: 'Liga para o Claude na conversa global, a mesma em todos os espaços de trabalho' })
  }
}
