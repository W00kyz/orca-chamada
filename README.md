# Chamada

Um botão na barra de status do Orca que liga para o Claude, em uma conversa global: a mesma em todos os espaços de trabalho. A voz é a do próprio Claude Code (`/voice call`).

> **In English:** a status bar button for [Orca](https://github.com/stablyai/orca) that calls one global Claude conversation, the same in every workspace, using Claude Code's own `/voice call`. The call runs in its own terminal tab. Interface in Brazilian Portuguese. Tested on Linux only. Not affiliated with Orca or Anthropic.

## Instalar

```bash
orca plugin install W00kyz/orca-chamada
```

O Orca lista os acessos pedidos e mostra o comando para aprovar. Você precisa do Orca 1.4.259 ou mais novo e do Claude Code com `/voice call` (testado na versão 2.1.358), com login em um plano que inclua chamadas de voz (beta).

Testado só no Linux. No macOS e no Windows pode não funcionar.

## Usar

- Clique em **📞 Ligar** ou aperte `Ctrl+Alt+L`. Clique de novo para desligar.
- O botão mostra o estado: `📞 Ligando…`, `🎙️ Ouvindo`, `🔊 Falando`, `🔇 No mudo`.
- **⚠️ Confirme no terminal:** o Claude perguntou se você confia na pasta. Responda na aba da chamada. Na pasta pessoal o Claude pergunta sempre; depois do seu primeiro "sim", o plugin o repete por você. Para desfazer, use **Chamada: esquecer as pastas confiáveis** na paleta de comandos.
- **⚠️ Veja a aba da chamada:** a ligação caiu ou há uma pergunta na tela. O microfone pode estar aberto; clicar no botão desliga.
- **Desligar não interrompe o trabalho.** Só a ligação acaba: o Claude continua na aba, e a próxima ligação volta para ela. Fechar a aba é que encerra tudo.
- Mudo: `ctrl+x m` na aba da chamada.
- Para começar do zero, use **Chamada: começar uma conversa nova** na paleta de comandos.

## Escolher a voz

O Claude Code ainda não guarda a voz das chamadas ([pedido aberto](https://github.com/anthropics/claude-code/issues/118428)). Como alternativa, grave um WAV pedindo a voz pelo nome e informe o caminho em **Configurações → Plugins → Chamada**. O plugin toca a gravação só para o Claude quando a chamada conecta, o que leva uns 13 segundos. A resposta ao pedido ainda sai na voz antiga; a nova começa na fala seguinte. Precisa de Linux com PipeWire (`pw-play`, `pw-link`, `pw-dump`).

Frase que funcionou nos testes: "Fale comigo em português do Brasil. Troque agora para a voz feminina, a que tem o nome Suave."

## O que esperar

- A chamada tem uma conversa própria, que continua de uma ligação para a outra. Ela roda na sua pasta pessoal, em uma aba "📞 Chamada" do espaço em foco.
- Ela não conhece o chat que está aberto. Diga de qual projeto está falando, e o Claude trabalha na pasta dele.
- Quanto mais longa a conversa, mais cada resposta gasta do seu plano. Comece uma nova de vez em quando.
- O áudio da chamada vai para a Anthropic, pelo próprio Claude Code.

## Acesso

Roda com acesso completo ao computador (`trusted-worker`), porque lê a tela da chamada e responde à pergunta de confiança com os comandos `orca terminal read` e `orca terminal send`. Com a gravação de voz configurada, também usa os comandos do PipeWire. Não acessa a rede. As permissões estão em `orca-plugin.json`.

## Desenvolver

```bash
orca plugin types .
orca plugin test .
orca plugin validate .
```

O desenho e as decisões estão em `docs/desenho.md`.

## Licença

[MIT](LICENSE). Projeto independente, sem vínculo com o Orca ou a Anthropic.
