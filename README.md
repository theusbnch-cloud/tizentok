# TikTizen (módulo TizenBrew)

Abre o site do TikTok em tela cheia na TV Samsung, com navegação de app de TV pelo controle remoto, busca com teclado na tela, troca de vídeo imediata, avanço automático e qualidade adaptativa.

A navegação segue o modelo dos apps de TV: barra lateral à esquerda, conteúdo no meio, controles do player embaixo, e o Voltar sempre sobe um nível.

| Onde | Controle | Ação |
|---|---|---|
| Vídeo | ▲ / ▼ | Vídeo anterior / próximo |
| Vídeo | OK | Mostra os controles (progresso, Pausar, −5 s, +5 s, Curtir, Perfil, Opções) |
| Vídeo | ► | +5 s (ou próxima foto) |
| Vídeo | ◄ ou Voltar | Abre a barra lateral |
| Controles | ◄ / ► · OK · Voltar | Escolhe · aciona · fecha (somem sozinhos após 5 s, ficam se pausado) |
| Barra lateral | ▲ / ▼ · OK · ► | Escolhe · abre · volta ao conteúdo |
| Barra lateral | Voltar | Vai para Para você; já em Para você, pergunta se quer sair |
| Busca e perfil | Setas · OK · Voltar | Move o foco · abre · tela anterior |
| Qualquer lugar | Segurar OK ou Azul | Opções |
| Qualquer lugar | Amarelo | Pesquisar (teclado na tela; OK no campo abre o teclado da TV) |
| Qualquer lugar | Vermelho / Verde | Desempenho / curtir |
| Qualquer lugar | CH + / −, ⏯ ▶ ⏸, ⏩ ⏪ | Trocar vídeo, tocar/pausar, avançar/voltar |

Diferença proposital em relação aos apps de vídeo: ▲ / ▼ trocam de vídeo mesmo com os controles abertos, porque é o gesto principal do TikTok.

## Abertura

O TizenBrew injeta o módulo assim que a página é criada: o visual entra montado o quanto antes, uma tela de abertura esconde o site carregando aos pedaços e sai assim que o primeiro vídeo toca (no máximo 6 s). O painel de desempenho mostra quanto cada etapa levou (linha **Abertura**).

Obs.: a opção `evaluateScriptOnDocumentStart` do TizenBrew não é usada de propósito: na versão atual dele, o módulo não abre com ela ligada.

## Opções (segurar OK ou Azul)

- **Curtir**, **Ver perfil do autor**, **Voltar 5 s**
- **Ao terminar:** repetir o vídeo (padrão do TikTok) ou ir para o próximo sozinho
- **Animação:** automática (desliga sozinha se a TV não der conta), ligada ou desligada
- **Qualidade:** automática, economia ou padrão do TikTok
- **Barra no vídeo:** visível ou escondida
- **Desempenho:** abre/fecha o painel
- **Recarregar página**

As opções que alternam ficam com o menu aberto e mostram o valor atual.

## Qualidade

- **Automática:** usa a melhor versão que o TikTok oferece para cada vídeo, até o limite que o decodificador da TV diz suportar com fluidez (4K, 1440p ou 1080p). Se a TV perder quadros ou o vídeo travar, desce um degrau (1440p, 1080p, 720p, 540p) e tenta subir de novo depois de 25 vídeos sem problema.
- **Economia:** até 720p.
- **Padrão do TikTok:** o módulo não interfere.

Ao atualizar o módulo, o que foi aprendido sobre a TV (limite de qualidade, animação) é refeito do zero.

## Painel de desempenho

Mostra resolução, fps, quadros perdidos, limite de qualidade, tempo médio de troca e erros. A linha **Listas ajustadas** conta quantas listas de vídeos o controle de qualidade conseguiu ajustar: se continuar em 0, o TikTok mudou a forma de entregar os vídeos e a qualidade está no padrão do site. A linha **Página** marca com ✗ o que o módulo não encontrou na página (lista, menu, curtir, autor), útil para descobrir o que quebrou quando o TikTok muda o site.

## Instalação

TizenBrew → gerenciador de módulos → Add GitHub Module → `theusbnch-cloud/tizentok`.

Projeto independente, sem vínculo com o TikTok ou a Samsung. Licença MIT. Inspirado em
[Shazamzafar/tiktok-tizen](https://github.com/Shazamzafar/tiktok-tizen) (MIT).
