# TikTizen (módulo TizenBrew)

Abre o site do TikTok em tela cheia na TV Samsung, com barra lateral para controle remoto, busca, troca de vídeo imediata, barra de progresso, avanço automático e qualidade adaptativa.

| Controle | Ação |
|---|---|
| ▲ / ▼ | Vídeo anterior / próximo |
| ◄ | Barra lateral: Pesquisar, Para você, Seguindo, Amigos, Novelas, LIVE, Perfil, Entrar, Compactar/Expandir |
| ► | +5 s (ou próxima foto) |
| OK | Pausar / continuar; nas grades, abrir |
| Segurar OK ou Azul | Opções (veja abaixo) |
| Voltar | Na busca e no perfil, volta à tela anterior; nos outros feeds, vai para Para você; 2x no Para você sai |
| CH + / − | Anterior / próximo |
| ⏯ / ▶ / ⏸ | Alternar / só tocar / só pausar |
| ⏩ / ⏪ | Avançar / voltar 5 s |
| Vermelho | Painel de desempenho |
| Verde | Curtir |
| Amarelo | Pesquisar |

Ao pausar ou avançar/voltar, aparece uma barra de progresso com o tempo do vídeo.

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
