/* Configuração do módulo de análise.
   proxy: endereço do teu Cloudflare Worker (ver LEIA-ME-ANALISE.md), por exemplo
   'https://dl-proxy.o-teu-nome.workers.dev'. Deixa vazio se a API funcionar diretamente no GitHub Pages. */
window.GA=window.GA||{};
GA.config={proxy:'https://dark-sunset-c7d8.rixardo-daniel-moreira1.workers.dev',
  /* Cópia de reserva no Firestore (só leitura). Preenche com os dados do teu projeto Firebase (ver LEIA-ME-FIREBASE.md).
     Estes dois valores são públicos por desenho: quem protege os dados são as regras em firestore.rules. */
  firebase:{projectId:'universal-game-review',apiKey:'AIzaSyDKwNYxRGnMj8X-8INx-t2eeZBaeh8VyLU'}};
