# Chamada: desenho

**Pedido:** um botão na barra de status do Orca que inicia uma conversa por voz, nos dois sentidos, usando o `/voice call` oficial do Claude Code.

## Por que um terminal

O chat do Orca roda o Claude Code sem interface própria, e ali o `/voice call` é recusado. Ele só funciona em um terminal. Por isso a chamada roda em uma aba de terminal.

## Fluxo

1. Clique no botão ou `Ctrl+Alt+L`.
2. O plugin usa a conversa global, cujo id fica guardado. Se ela ainda não existe, é criada.
3. Abre um terminal em segundo plano com `cd ~ && claude --resume <id> --name 'Chamada global' '/voice call'` (ou `--session-id <id>` na primeira vez).
4. Lê a tela desse terminal a cada segundo e mostra o estado no botão.
5. Outro clique envia `ctrl+x h`, que encerra só a ligação. O terminal fica aberto, e a próxima ligação digita `/voice call` nele.

## Decisões

- **Uma conversa global, e não cópias dos chats** (desde a 0.4.0). Fica na pasta pessoal, porque o Claude Code só continua uma conversa na pasta em que ela nasceu.
- **Uma chamada por vez.** Clicar em qualquer espaço de trabalho desliga a que estiver ativa.
- **Confiar em uma pasta é decisão da pessoa.** O plugin mostra o terminal para ela responder. Só repete o "sim" quando ela já o deu para a mesma pasta e o Claude Code avisa que não guarda a resposta ("lasts for this session only", como na pasta pessoal). Nenhuma outra pergunta é respondida. A pergunta vem antes da chamada, então não dá para respondê-la por voz.
- **Desligar não fecha o terminal** (desde a 0.5.0), porque o Claude pode estar trabalhando. A ligação só conta como encerrada quando a linha de estado some e o microfone está fechado (conferido no PipeWire), ou quando o terminal some. Sem essa prova, o botão pede para ver a aba.
- **Só um UUID entra no comando** como id da conversa.
- **A tela é lida pela CLI `orca`**, porque a leitura da API de plugins não inclui a linha de estado da chamada.

## Fora do escopo

Levar o que foi dito para outros chats, botão de mudo próprio (`ctrl+x m` na aba já faz isso) e chamadas com agentes que não sejam o Claude.
