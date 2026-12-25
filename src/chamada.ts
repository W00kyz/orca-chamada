import { comandoDaChamada, escolherConversa, type Conversa } from './comando'
import { lerPergunta, lerTela, type EstadoDaTela } from './tela'

export type Botao = { text: string; tone: 'neutral' | 'accent' | 'success' | 'warning'; tooltip: string }

/** Tudo o que a chamada usa de fora, para os testes trocarem. */
export type Ambiente = {
  foco: () => Promise<{ id: string; nome: string } | null>
  conversas: (espacoId: string) => Promise<Conversa[]>
  abrir: (espacoId: string, titulo: string, comando: string) => Promise<string>
  fechar: (terminalId: string) => Promise<void>
  mostrarTerminal: (terminalId: string) => Promise<void>
  /** As linhas da tela; null quando o terminal não existe mais. Lança se não der para saber. */
  lerTela: (terminalId: string) => Promise<string[] | null>
  teclar: (terminalId: string, tecla: 'baixo' | 'enter') => Promise<void>
  /** Pede a voz preferida na chamada desta cópia; chama `aoComecar` só se houver o que pedir. */
  pedirVoz: (copia: string, aoComecar: () => Promise<void>) => Promise<void>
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
  /** Leituras seguidas sem a linha da chamada. */
  faltas: number
  /** Já mostrou o terminal pelo problema atual. */
  chamouAtencao: boolean
  /** Pasta em que a pessoa está decidindo se confia. */
  pastaPerguntada: string | null
  /** Teclas já enviadas para repetir o "sim" da pessoa. */
  teclas: number
  /** Cópia à qual ainda falta pedir a voz; a cada conexão a voz volta ao padrão. */
  copia: string | null
  faltaVoz: boolean
}

const TITULO_DA_ABA = '📞 Chamada'
const PRAZO_PARA_ABRIR_MS = 30_000
// Uma leitura pode pegar a tela no meio de um redesenho.
const FALTAS_PARA_AVISAR = 3
const COPIAS_LEMBRADAS = 50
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
  tooltip: 'A chamada pode ter terminado ou esperar uma resposta sua. Clique para fechar a aba e desligar.'
}

export class Chamada {
  private atual: Ativa | null = null
  private ocupada = false
  private conferindo = false
  private nomeDoFoco: string | null = null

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

  async focoMudou(nome: string | null): Promise<void> {
    this.nomeDoFoco = nome
    if (!this.atual) {
      await this.mostrarParado()
    }
  }

  /** Volta a acompanhar uma chamada aberta antes de o plugin reiniciar. */
  async retomar(): Promise<void> {
    const terminalId = await this.amb.ler('chamada')
    if (typeof terminalId !== 'string') {
      return
    }
    this.atual = this.nova(terminalId)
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
      await this.amb.avisar('Abra um espaço de trabalho para ligar', 'A chamada usa o chat do espaço que está em foco.')
      return
    }
    this.nomeDoFoco = foco.nome
    await this.amb.mostrarBotao(BOTOES.conectando)
    try {
      const guardadas = await this.amb.ler('copias')
      const copias = Array.isArray(guardadas) ? guardadas.filter((id) => typeof id === 'string') : []
      const origem = escolherConversa(await this.amb.conversas(foco.id), copias)
      const copia = this.amb.novoId()
      await this.amb.guardar('copias', [...copias, copia].slice(-COPIAS_LEMBRADAS))
      const terminalId = await this.amb.abrir(foco.id, TITULO_DA_ABA, comandoDaChamada({ origem, copia, linux: this.amb.linux }))
      this.atual = this.nova(terminalId, copia)
      await this.amb.guardar('chamada', terminalId)
    } catch (erro) {
      this.amb.registrar(`não abri a chamada: ${String(erro)}`)
      if (!this.atual) {
        await this.mostrarParado()
        await this.amb.avisar('Não consegui abrir a chamada', String(erro))
      }
    }
  }

  private async desligar(ativa: Ativa): Promise<void> {
    try {
      await this.amb.fechar(ativa.terminalId)
    } catch (erro) {
      // Só está desligada se o terminal sumiu: senão o microfone segue aberto.
      const sumiu = await this.amb.lerTela(ativa.terminalId).then((linhas) => linhas === null, () => false)
      if (!sumiu) {
        this.amb.registrar(`não fechei a chamada: ${String(erro)}`)
        await this.amb.avisar('Não consegui desligar a chamada', `Feche a aba "${TITULO_DA_ABA}" para desligar o microfone.`)
        await this.amb.mostrarTerminal(ativa.terminalId).catch(() => undefined)
        return
      }
    }
    await this.encerrar()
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
    if (!ativa.faltaVoz || !ativa.copia) {
      return
    }
    ativa.faltaVoz = false
    await this.amb.pedirVoz(ativa.copia, () => this.amb.mostrarBotao(PEDINDO_VOZ)).catch((erro: unknown) => this.amb.registrar(`não pedi a voz: ${String(erro)}`))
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
  // microfone pode estar aberto, a chamada só é dada por encerrada quando o terminal some.
  private async semLinha(ativa: Ativa): Promise<void> {
    ativa.faltas += 1
    const normal = ativa.conectou
      ? ativa.faltas < FALTAS_PARA_AVISAR
      : this.amb.agora() - ativa.desde <= PRAZO_PARA_ABRIR_MS
    if (normal) {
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

  private nova(terminalId: string, copia: string | null = null): Ativa {
    return {
      terminalId,
      desde: this.amb.agora(),
      conectou: false,
      faltas: 0,
      chamouAtencao: false,
      pastaPerguntada: null,
      teclas: 0,
      copia,
      faltaVoz: true
    }
  }

  private async encerrar(): Promise<void> {
    this.atual = null
    await this.amb.guardar('chamada', null)
    await this.mostrarParado()
  }

  private mostrarParado(): Promise<void> {
    const nome = this.nomeDoFoco
    return this.amb.mostrarBotao({
      text: nome ? `📞 Ligar: ${nome}`.slice(0, 40) : '📞 Ligar',
      tone: 'neutral',
      tooltip: 'Liga para a conversa do Claude usada por último neste espaço de trabalho'
    })
  }
}
