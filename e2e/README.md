# Simulador de TV (e2e)

Roda o TikTizen no **tiktok.com de verdade**, do jeito mais parecido possível com a TV:

- **Motor da TV:** Chromium 94 (Tizen 7, perfil `tv`) Chromium 85 (Tizen 6.5, perfil `tv65`) ou Chromium 69 (Tizen 5.5, TVs 2020, perfil `tv55`), com H.264/AAC (via Electron 15 / 10 / 4), janela 1920×1080, user agent do Tizen.
- **Injeção igual à do TizenBrew:** `Runtime.evaluate` do `userScript.js` em cada contexto de execução novo.
- **Teclas do controle de verdade** (`Input.dispatchKeyEvent`: setas, OK, Voltar 10009, coloridas 403–406), inclusive segurar OK.
- **CPU 4× mais lenta e rede de Wi-Fi** (25 Mbit/s, 40 ms).

Cada passo grava foto, estado do módulo, vídeo (resolução, quadros perdidos), tarefas longas e o HTML dos avisos do TikTok em `e2e/out/<perfil>/`, e o fim imprime um resumo (abertura, tempo de troca, erros).

```
cd e2e
npm install
cd el94 && npm install electron@15.5.7 && cd ..
cd el85 && npm install electron@10.4.7 && cd ..
node tv.js --profile tv            # Tizen 7 (Chromium 94)
node tv.js --profile tv65          # Tizen 6.5 (Chromium 85)
node tv.js --profile tv55          # Tizen 5.5 (Chromium 69): o TikTok atual nao roda nele (usa ?. e ??)
node tv.js --profile tv --sem-modulo --only abertura,feed   # o mesmo TikTok sem o módulo, para comparar
node tv.js --profile perf          # Chrome instalado, CPU 4× mais lenta
```

Limites: é uma emulação, não a TV. O decodificador, a GPU e a memória da TV não são simulados; o teste final continua sendo na TV. No aviso de visitante, o simulador confere a navegação do formulário de aniversário e dos termos, mas **não preenche data nem aceita termos**: tira o aviso só da página de teste para seguir com o roteiro.

Fica fora do CI porque depende do site ao vivo.
