# Chamada: desenho

**Pedido:** um botão na barra de status do Orca que inicia uma conversa por voz, nos dois sentidos, usando o `/voice call` oficial do Claude Code.

## Por que um terminal

O chat do Orca roda o Claude Code sem interface própria, e ali o `/voice call` é recusado. Ele só funciona em um terminal. Por isso a chamada roda em uma **cópia** do chat, em outra aba do mesmo espaço de trabalho.

## Fluxo

1. Clique no botão ou `Ctrl+Alt+L`.
2. O plugin escolhe a conversa do Claude no espaço de trabalho em foco: primeiro as que estão abertas, depois a mais recente. Cópias feitas por chamadas anteriores não contam. Sem conversa, a chamada começa uma nova.
3. Abre um terminal em segundo plano com `claude --resume <id> --fork-session --session-id <novo> --name '…' '/voice call'`.
4. Lê a tela desse terminal a cada segundo e mostra o estado no botão.
5. Outro clique fecha o terminal, o que encerra a chamada.

## Decisões

- **Uma chamada por vez.** Clicar em qualquer espaço de trabalho desliga a que estiver ativa.
- **Confiar em uma pasta é decisão da pessoa.** O plugin mostra o terminal para ela responder. Só repete o "sim" quando ela já o deu para a mesma pasta e o Claude Code avisa que não guarda a resposta ("lasts for this session only", como na pasta pessoal). Nenhuma outra pergunta é respondida. A pergunta vem antes da chamada, então não dá para respondê-la por voz.
- **Só o botão fecha o terminal**, e a chamada só conta como desligada quando o terminal some. Se a linha de estado sumir da tela (a chamada caiu ou uma pergunta a cobriu), o botão pede para ver a aba, porque o microfone pode estar aberto.
- **Nomes de chat são texto não confiável.** Só letras, números e espaços entram no comando.
- **A tela é lida pela CLI `orca`**, porque a leitura da API de plugins não inclui a linha de estado da chamada.

## Fora do escopo

Levar o que foi dito de volta ao chat original, botão de mudo próprio (`ctrl+x m` na aba já faz isso) e chamadas com agentes que não sejam o Claude.
