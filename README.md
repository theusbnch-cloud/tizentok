# TikTizen (módulo TizenBrew)

Abre o site do TikTok em tela cheia na TV Samsung, com navegação de app de TV pelo controle remoto, busca com teclado na tela, troca de vídeo imediata, avanço automático e qualidade adaptativa.

A navegação segue o modelo dos apps de TV: barra lateral à esquerda, conteúdo no meio, controles do player embaixo, e o Voltar sempre sobe um nível.

| Onde | Controle | Ação |
|---|---|---|
| Vídeo | ▲ / ▼ | Vídeo anterior / próximo |
| Vídeo | OK | Mostra os controles (progresso, Pausar, −5 s, +5 s, Curtir, Comentários, Perfil, Som, Auto, Opções) |
| Vídeo | ► | +5 s (ou próxima foto) |
| Vídeo | ◄ ou Voltar | Abre a barra lateral |
| Controles | ◄ / ► · OK · Voltar | Escolhe · aciona · fecha (somem sozinhos após 5 s, ficam se pausado) |
| Barra lateral | ▲ / ▼ · OK · ► | Escolhe · abre · volta ao conteúdo |
| Barra lateral | Voltar | Vai para Para você; já em Para você, pergunta se quer sair |
| Busca e perfil | Setas · OK · Voltar | Move o foco · abre · tela anterior |
| Avisos do TikTok (login, cookies, comentários, compartilhar, verificação…) | Setas · OK · Voltar | Move o foco dentro do aviso · escolhe · fecha (se o aviso não fechar, o segundo Voltar oferece Voltar ao início ou Recarregar) |
| Qualquer lugar | Segurar OK ou Azul | Opções |
| Qualquer lugar | Amarelo | Pesquisar (teclado na tela; OK no campo abre o teclado da TV) |
| Qualquer lugar | Vermelho / Verde | Desempenho / curtir |
| Qualquer lugar | CH + / −, ⏯ ▶ ⏸ ⏹, ⏩ ⏪ | Trocar vídeo, tocar/pausar/parar, avançar/voltar (com controle de repetição) |

Diferença proposital em relação aos apps de vídeo: ▲ / ▼ trocam de vídeo mesmo com os controles abertos, porque é o gesto principal do TikTok.

## Abertura

O TizenBrew injeta o módulo assim que a página é criada: o visual entra montado o quanto antes, uma tela de abertura esconde o site carregando aos pedaços e sai assim que o primeiro vídeo toca (no máximo 6 s). A tela de abertura aparece só ao abrir o app: busca, perfil e as outras telas trocam sem ela, e enquanto as miniaturas ou o vídeo não chegam aparecem as duas bolinhas (azul e vermelha) do TikTok. O painel de desempenho mostra quanto cada etapa levou (linha **Abertura**).

O app abre sempre no tema escuro (o tema claro do TikTok na TV deixava as miniaturas brancas enquanto carregavam); para usar o tema escolhido no TikTok, veja **Tema** nas Opções.

Obs.: a opção `evaluateScriptOnDocumentStart` do TizenBrew não é usada de propósito: na versão atual dele, o módulo não abre com ela ligada.

## Opções (segurar OK ou Azul)

- **Curtir**, **Ver perfil do autor**, **Ler descrição** (texto completo do vídeo), **Voltar 5 s**
- **Legendas:** liga/desliga, quando o vídeo tiver
- **Tema:** escuro (padrão) ou o do TikTok
- **Rolagem automática:** passa para o próximo vídeo sozinho quando o atual termina (desligada, o vídeo repete como no TikTok). Também no botão **Auto** dos controles. Posts de foto passam depois de 9 s. Com ela ligada, as LIVEs do Para você são puladas
- **Um vídeo por vez:** desligado (padrão desde a 3.5.3: numa Q60T o app caiu bem na hora em que o vídeo guardado era liberado). O TikTok deixa o próximo vídeo já carregado e decodificado; na TV, que tem um decodificador só, isso fazia o vídeo da tela ficar preto, parar ou recomeçar do início. Ligado, o próximo só recebe o vídeo quando você aperta ▼ (a troca espera no máximo 0,6 s ele ficar pronto)
- **Animação:** automática (desliga sozinha se a TV não der conta), ligada ou desligada
- **Qualidade:** automática, economia ou padrão do TikTok
- **Codec seguro (H.264 30p):** ligado por padrão na TV. Prefere H.264 até 30 fps e evita AV1/HEVC/60 fps quando há alternativa, reduzindo conflitos no decodificador de hardware e nos clusters de memória das TVs Samsung
- **Barra no vídeo:** visível ou escondida
- **Desempenho:** abre/fecha o painel
- **Diagnóstico:** tela com tudo o que o módulo procura na página (✓ achou / ✗ não achou), tempos e últimos erros. Se algo quebrar, uma foto dessa tela basta para corrigir
- **Recarregar página**

As opções que alternam ficam com o menu aberto e mostram o valor atual.

## Qualidade

- **Automática:** usa a melhor versão que o TikTok oferece para cada vídeo, até o limite que o decodificador da TV diz suportar com fluidez (4K, 1440p ou 1080p). Se a TV perder quadros ou o vídeo travar, desce um degrau (1440p, 1080p, 720p, 540p) e tenta subir de novo depois de 25 vídeos sem problema.
- **Economia:** até 720p.
- **Padrão do TikTok:** o módulo não interfere.

Ao atualizar o módulo, o que foi aprendido sobre a TV (limite de qualidade, animação) é refeito do zero.

## Avisos do TikTok

Qualquer janela que o TikTok abre por cima (login, aniversário, termos, cookies, interesses, comentários, compartilhar, denúncia, lista de seguidores, verificação) recebe o foco sozinha: as setas andam só dentro dela e o Voltar fecha.

Sem conta, o TikTok pede login de tempos em tempos. Voltar = **Pular**; depois ele pede a data de nascimento (OK abre Mês/Dia/Ano, ▲▼ escolhem, OK confirma, ► vai para o próximo campo) e os termos. Para entrar na conta, use **Entrar** na barra lateral: abre a página inteira do QR code (no simulador de TV ela carrega; o QR dentro da janelinha do TikTok podia ficar girando para sempre). Se o Pular não responder, o segundo Voltar esconde o aviso de login. Na verificação de arrastar a peça (captcha), ◄ ► arrastam a peça (segurar acelera, o movimento tem a pequena variação de uma mão), OK solta e Voltar desfaz; o Voltar fora do arraste oferece **Resolver com o controle**, **Fechar a verificação**, **Recarregar** ou **Voltar ao início**. Quem decide se a verificação passou é o TikTok: se ele recusar, Recarregar costuma trazer outra. Se o TikTok não carregar em 15 s, aparece um aviso com Recarregar e Diagnóstico.

## Velocidade

O avatar e as imagens começam a carregar antes de você chegar neles, e a TV já abre a conexão com os servidores de vídeo e imagem do TikTok. Nas grades (busca, perfil, Explorar) as miniaturas das próximas três telas carregam antes de você rolar até elas. A busca é feita pela própria caixa de pesquisa do TikTok, sem recarregar a página, e o ciclo do módulo roda no começo de cada quadro da tela, para não fazer a TV recalcular a página duas vezes.

Nas TVs com Tizen 6.5 (Chromium 85), o módulo traduz para o navegador antigo as regras de layout novas que o TikTok usa (`inset`, `padding-inline`…): sem isso, a coluna de curtidas caía em cima da descrição e partes da página iam para baixo da barra lateral. Na TV o módulo **não** força o carregamento do próximo vídeo e, com **Um vídeo por vez** ligado, também não deixa o TikTok fazer isso: as TVs Samsung costumam ter um decodificador de vídeo só, e outro vídeo carregando fazia o atual ficar preto, pausar ou recomeçar logo depois de começar. Isso também diminui pela metade o vídeo guardado na memória.

- **Bloquear anúncios:** ligado (padrão). Os posts patrocinados chegam nos dados do feed marcados como anúncio (`isAd`) e são tirados da lista antes de o TikTok montar a tela; se algum escapar, o vídeo com o selo "Patrocinado" é pulado. Publis feitas pelo próprio criador são vídeos normais e continuam aparecendo
- **Limitar buffer do vídeo:** desligado (padrão desde a 3.5.4). Ligado, o vídeo fica guardado no máximo ~30 s à frente do ponto em que está; vale na próxima abertura. Com as duas opções desligadas o módulo não mexe nos vídeos do TikTok (só na escolha de qualidade, que pode ser **padrão do TikTok**).

Se o app fechar sozinho, na próxima abertura aparece um aviso e o **Diagnóstico** mostra as últimas ações antes da queda (trocas, memória, erros do vídeo). Uma foto dessa tela ajuda a achar a causa.

Às vezes, ~1,5 s depois de uma troca, o TikTok punha o foco no vídeo anterior; o navegador rolava a lista de volta e o vídeo anterior recomeçava ("toca meio segundo, pisca e volta"). Desde a 3.5.5 o módulo bloqueia esse foco fora do vídeo atual.

Na TV (tela 1080p) a qualidade vai até **1080p**: vídeo vertical acima disso é raro no TikTok e as versões maiores só gastam memória e decodificador. **Qualidade → padrão do TikTok** desliga essa escolha. Engasgos de internet baixam a qualidade só até fechar o app; quadros perdidos (decodificador) ficam salvos.

Pré-download dos próximos vídeos: testado e descartado. O registro de rede mostrou que o próprio TikTok já baixa o começo dos ~4 vídeos seguintes; baixar de novo só lia o cache.

As bolinhas de carregamento no vídeo são as do próprio TikTok; as do módulo só aparecem nas telas em que ele não mostra nada (grades). Quando disponível, o módulo lê a memória livre real da TV, o modelo e alertas de pouca memória via `tizen.systeminfo` (com fallback para `performance.memory`): perto do limite do sistema ele recarrega a página na próxima troca de vídeo, antes de o `resourced` encerrar o app em silêncio. Vídeos já removidos da página têm `src` limpo e `load()` chamado para liberar o decodificador nativo imediatamente, e ao sair para segundo plano todos os vídeos são pausados. Na TV o módulo também força `border-radius: 0` nos contêineres do vídeo para preservar o *video hole* do decodificador.

Em `compat()`, além de `.at()` e da tradução de CSS lógico no Chromium 85 (Tizen 6.5), o módulo fornece polyfills condicionais de `Object.hasOwn` e `structuredClone` (ausentes no Tizen 6.5/7) e estende a simplificação de `:not(...)` composto para `closest`, `querySelector` e `querySelectorAll`.

Se o vídeo pausar sem você ter pedido, o módulo volta a tocar sozinho (a pausa pelo botão Play continua valendo). Se a TV barrar o som automático, ele toca sem som e avisa. A linha **Pausas retomadas** do painel de desempenho conta quantas vezes isso aconteceu, e a linha **Módulo** mostra quanto o TikTizen gasta da TV por ciclo. O painel de desempenho mostra em **Info do vídeo** quanto tempo o curtir e o avatar levam para aparecer depois que o vídeo começa.

## Painel de desempenho

Mostra resolução, fps, quadros perdidos, limite de qualidade, tempo médio de troca e erros. A linha **Listas ajustadas** conta quantas listas de vídeos o controle de qualidade conseguiu ajustar: se continuar em 0, o TikTok mudou a forma de entregar os vídeos e a qualidade está no padrão do site. A linha **Página** marca com ✗ o que o módulo não encontrou na página (lista, menu, curtir, autor), útil para descobrir o que quebrou quando o TikTok muda o site.

## Instalação

TizenBrew → gerenciador de módulos → Add GitHub Module → `theusbnch-cloud/tizentok`.

Depois de uma atualização, feche o TizenBrew por completo (ou tire a TV da tomada por alguns segundos). A lista do TizenBrew pode mostrar a versão antiga por algumas horas por causa do cache do jsDelivr; a versão em uso aparece no painel de desempenho.

## Desenvolvimento

`e2e/` tem um simulador de TV: roda o módulo no tiktok.com de verdade num Chromium 94 ou 85 com H.264 (o motor das TVs Tizen 7 e 6.5), aperta as teclas do controle e grava fotos e tempos de cada passo. Veja `e2e/README.md`.

`cd test && npm install && npm test` confere que o `userScript.js` é ES5 puro (exigência do Chromium antigo da TV) e roda os testes de navegação numa página simulada (jsdom). O GitHub Actions roda o mesmo a cada envio e limpa o cache do jsDelivr quando a `main` muda.

Projeto independente, sem vínculo com o TikTok ou a Samsung. Licença MIT. Inspirado em
[Shazamzafar/tiktok-tizen](https://github.com/Shazamzafar/tiktok-tizen) (MIT).
