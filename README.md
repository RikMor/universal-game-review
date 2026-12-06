# Universal Game Review

Plataforma pessoal de análise, revisão e treino de videojogos. Corre 100% no navegador: os vídeos, demos e projetos ficam guardados no teu dispositivo (IndexedDB), sem servidor nem base de dados.

## O que já funciona

- **Página inicial** com a lista de jogos (CS2 e Deadlock; mais jogos em breve).
- **Biblioteca por jogo**: projetos (pastas) com o ficheiro importado e marcadores.
- **Interface do visualizador reorganizada** (3 colunas, nada fica por cima de nada): à esquerda as cartas dos T e o painel de ferramentas (Desenhar, Maquete, Notas, Vista) até ao fundo; à direita as cartas dos CT e os logs; ao centro o placar, o mapa e, por baixo, a barra com a **timeline**, o **seletor de ronda + Sem buytime**, os controlos de reprodução e a velocidade. As notas (criar, lista e leitura) abrem **ao lado direito do painel de ferramentas**. Em ecrãs estreitos (telemóvel) tudo fica empilhado.
- **Desenhos ligados às notas**: ao criar uma nota, "Anexar os desenhos desta ronda" passa os desenhos soltos para dentro da nota (✏️). Só aparecem no mapa quando a nota está aberta e apenas durante o tempo escolhido (por defeito 3 s; de 1 s a ronda toda, no painel Criar nota ou ao abrir a nota) a partir do instante da nota (no quadro, sempre); a borracha também os apaga.
- **Leitor de vídeo** (mp4/webm): velocidade 0.25×–2×, saltos de 5 s e marcadores com nota ligados ao instante.
- **Leitor de demos CS2 (`.dem`, beta)**, lido localmente com WebAssembly:
  - radar 2D com jogadores, direção do olhar, vida e killfeed;
  - placar, tempo e número da ronda;
  - timeline **só da ronda atual**, com as kills marcadas (cor da equipa);
  - seletor de rondas (◀ lista ▶) por baixo do placar;
  - velocidades 0.25× a 4× e saltos de ±5 s / ±15 s;
  - **cartas dos jogadores** com arma (principal ou pistola), dinheiro, colete/capacete, kit de defusa, bomba e utilidades (☁ smoke, ⚡ flash, 🔥 molotov/incendiária, 💥 HE);
  - **relógio da ronda** em contagem decrescente: compras (buytime) → 1:55 → bomba 0:40. A opção **Buytime** (ao lado do seletor de rondas) liga/desliga o tempo de compras na ronda e na timeline, e fica guardada no navegador;
  - **utilidades no mapa**: aparecem no canto superior esquerdo **só quando a Maquete está ligada**; Smoke / Molo / Flash / HE / Bomba são colocadas na maquete e podem ser arrastadas (botão direito ou ⌫ apaga);
  - **cor livre** nos desenhos e nas notas (seletor de cor ao lado das 5 cores);
  - **tiros**: rasto curto da arma na direção do olhar de quem dispara (opção **Tiros**);
  - **caveiras** ☠ no local onde cada jogador morreu, até ao fim da ronda;
  - **notas ao vivo**: aparecem no canto inferior direito durante 10 s a partir do instante em que foram escritas, com a cor escolhida.
  - **T à esquerda e CT à direita** (placar e cartas dos jogadores);
  - **ecrã largo**: o replay ocupa a largura toda da janela e a altura restante; o botão ⛶ passa a ecrã inteiro;
  - **utilidades dos jogadores no radar**: smokes (18 s), molotovs (enquanto ardem), flashes e HE aparecem no local de detonação, com a cor da equipa de quem lançou; a opção **Utilidades** liga/desliga. As trajetórias no ar ainda não são mostradas;
  - **notas com título e texto** (Ctrl+Enter adiciona), com cor livre; o nome do projeto aparece ao lado de "← Jogo" no topo;
  - piso superior/inferior (Nuke, Train, Vertigo…);
  - **desenhos** sobre o radar: livre, linha, seta, círculo, texto e borracha, em 5 cores, ligados ao instante da partida (visíveis 5 s / 10 s / 30 s ou a ronda toda), com desfazer e limpar ronda;
  - **notas** por instante (painel 📝 Notas): clicar numa nota salta para esse momento; aparecem como losangos amarelos na timeline da ronda;
  - desenhos e notas ficam guardados no navegador, por projeto (registo `<id>:anno` no IndexedDB), sem reescrever o ficheiro da demo.
- **Quadro tático (só o mapa)**: num projeto vazio do CS2, "Usar só o mapa" abre o radar do mapa escolhido (25 mapas, com piso inferior) para desenhar estratégias e escrever notas, sem precisar de demo. Cada mapa guarda os seus próprios desenhos e notas.
- **🧩 Maquete** (no quadro tático e dentro da demo): jogadores T/CT arrastáveis no radar para montar estratégias. `+ T` / `+ CT` adicionam, duplo clique renomeia, `⌫` apaga e `☠ Matar` liga atirador → vítima (setas numeradas; a vítima fica a cinzento com ☠; lista de mortes no canto inferior esquerdo). Na demo, **cada vez que clicas em Maquete** os jogadores ficam nas posições do instante atual e `↻ Repor` volta a tirar a "fotografia". Ao criar uma nota com a maquete ligada, a opção "Anexar a maquete" guarda uma cópia (jogadores, mortes e utilidades) na nota; ao abrir a nota a maquete é restaurada; no quadro, parte de 5 T + 5 CT. Guardada por ronda (demo) ou por mapa (quadro).
- **Barra de ferramentas** (cursor, desenho, ↶, 🗑, Maquete, Notas, Utilidades, Tiros, ⛶) no canto inferior esquerdo, fora da timeline.
- **Sem buytime**: marcado, salta logo o tempo de compras (o relógio da ronda e a timeline começam quando o buytime acaba), na ronda atual e nas seguintes. A etiqueta de tempo da timeline mostra o mesmo relógio do topo.
- **Logs detalhados da ronda** no canto inferior direito: compras, granadas lançadas, flashes (quem cegou quem e quanto tempo), dano (quem tirou quanto a quem, arma, zona do corpo, vida restante, fogo amigo), kills (cabeça, parede, smoke, distância, assists), bomba (largada, apanhada, plantar/desarmar) e fim da ronda, com filtros por categoria. O relógio do topo mostra os T e CT vivos; clicar numa linha salta para esse momento. O conteúdo das notas aparece ao lado do menu inferior esquerdo.
- **Notas**: só o título aparece (nas notas ao vivo e na lista); o ✕ para apagar fica no canto superior esquerdo; o botão 📝 Notas abre a lista no canto inferior direito e, ao escolher uma nota, mostra o texto e salta para o momento.
- **Números nos jogadores e nomes opcionais**: cada jogador do mapa (replay e Maquete) mostra um número dentro da bola — T de 0 a 4, CT de 5 a 9, pela posição. Nas cartas dos jogadores, a faixa laranja/azul da esquerda (com o número) serve de pega: **arrasta-a para cima/baixo** para mudar a posição e, com ela, o número (fica guardado no projeto). A opção **Nomes** (na Vista) esconde/mostra os nomes no mapa.
- **Painel "Criar nota" automático**: ao escolher uma ferramenta de desenho ou ao ligar a Maquete, o painel Criar nota abre sozinho (✕ fecha) para anexares logo os desenhos/a maquete a uma nota.
- **Revisão coach → aluno (Guardar / Abrir)**: no cabeçalho, ao lado de "Dados guardados localmente no teu dispositivo" (só aparecem dentro de uma demo ou quadro). O coach faz os desenhos, notas e maquetes e carrega em **Guardar**: é descarregado um ficheiro pequeno `nome_mapa_data.ugr.json` com tudo o que fez (desenhos, notas com maquete anexada, maquetes por ronda e a ordem/números dos jogadores). O aluno abre o **mesmo projeto com a mesma demo** (ou um quadro tático, se a revisão for de um quadro), carrega em **Abrir** e escolhe o ficheiro. Se o aluno já tiver notas/desenhos, é perguntado se quer juntá-los (não duplica ao importar duas vezes). Se o ficheiro for de outra demo ou outro mapa, avisa antes de importar. A demo em si não vai no ficheiro (é grande): o aluno tem de ter a mesma `.dem`.
- Radares incluídos para 25 mapas (ver `assets/radars/radars.json`).

- **Deadlock — menu Jogador / Coach** (`index.html#deadlock`): duas cartas; *Jogador* (perfil, pesquisa, partida ao vivo, equipa manual, meta e builds) e *Coach* (analisar, comparar, ao vivo, equipa manual, meta + **Projetos e sessões de treino** com criar/ver projetos).
- **Perfil do jogador (Deadlock)**: rank atual (com estimativa pela última ranked se a API não o tiver), últimas 20 partidas, 6 heróis mais jogados (com "ver todos"), histórico de 10 em 10 com detalhe das duas equipas ao clicar, partidas analisadas = todas por defeito.
- **Equipa manual (05/12/2026)**: cada herói tem o seu botão *Copiar build* (código da build desse herói contra a equipa contrária). As caixas mostram a lane: 1.º e 2.º = York, 3.º e 4.º = Broadway (meio), 5.º e 6.º = Greenwich. Ao escolher um herói o foco passa à caixa seguinte da mesma equipa. Os itens recomendados têm um seletor do campeão (qualquer um dos escolhidos) e mostram exatamente os separadores e itens que vão no código: T1–T4 com a descrição a dizer quando comprar ("Comprar entre 5:20 e 12:20", do tempo médio de compra dos itens) e, na descrição de cada item no jogo, contra que heróis ajuda ("contra Abrams, Kelvin · precisa de X"); depois um "Situacional · contra <herói>" por inimigo (só itens que não estão já nos tiers). A coluna "Ganho contra a equipa" do site mostra os mesmos heróis. Os situacionais são opcionais: caixa "Incluir separadores situacionais" (guardada no navegador) que afeta a página e o código copiado. As lanes têm cor: York amarelo, Broadway azul, Greenwich verde. Nesta página já não há a secção "Código da build" no fim; nas outras páginas (meta, partida em direto) continua.
- **Perfil (05/12/2026)**: os controlos (modos de jogo, partidas analisadas, "Este sou eu", comparar) estão à direita do nome. A coluna principal tem dois separadores: *Visão geral* e *Com quem joga* (carrega sozinho: quem jogou na mesma equipa, `mate-stats`, e na equipa adversária, `enemy-stats`, só jogadores com 2 ou mais partidas; o endpoint `enemy-stats` ainda não foi confirmado contra a API real). *Itens* é um separador do menu principal (`#dl/items`, ou `#dl/items/ID` para outro jogador): itens mais usados nas últimas 10–50 partidas, com % de builds, vitórias e compra média, filtro por modo e herói, e a build final de cada partida (`DL.myBuild()`, guardado 60 dias no navegador). Equipa manual: a tecla Tab escolhe o herói em destaque, como o Enter.
- **Recomendações contra a equipa (05/12/2026)**: não há itens forçados (sem lista de "anti-debuff"). Cada item recebe um ganho (pp) contra cada inimigo: com os dados do próprio herói quando há 30 ou mais partidas com o item contra esse inimigo; senão, com o desempenho do item contra esse inimigo em todos os heróis (menos peso, e retirado o efeito médio do inimigo em todos os itens). Metade de cada tier é escolhida por esse ganho e o resto pela taxa de vitórias. Só podem aparecer itens que o herói já comprou 40 ou mais vezes.
- **Histórico: nota e posição + separador Itens (04/12/2026)**: cada partida do histórico mostra a nota (S–D) e a posição (#1–#12) do jogador, calculadas por `rate()` em `js/dl/deadlock.js` (fórmula própria, não a do Tracklock). Como a lista da API não traz isto, `DL.myRating()` vai buscar os metadados de cada partida visível (3 de cada vez) e guarda o resultado 60 dias no navegador. Ao abrir uma partida há dois separadores: *Visão geral* (com coluna Nota) e *Itens* (build de cada jogador por ordem de compra, com ícone, minuto e cor por tipo; botão para mostrar os itens vendidos/melhorados). A página completa da partida também tem a coluna Nota.

## Ainda não existe

- Deadlock (o `.dem` é Source 2, deve usar o mesmo parser; falta testar e ter o radar).
- Vista 3D com o mapa texturizado.
- Desenhos e notas no leitor de vídeo (por agora só nas demos), gravação de voz, treinos múltiplos por partida, exportação PDF/vídeo/projeto (fases 4–9 do plano).

## Estrutura

```
index.html                 página única (hash routing: #cs2, #cs2/<projeto>)
css/style.css              estilos (tema claro/escuro automático)
js/app.js                  rotas, IndexedDB, biblioteca, leitor de vídeo e marcadores
js/demo-viewer.js          leitura da demo, radar 2D, reprodução, desenhos e notas
js/vendor/demoparser.js    glue do parser (expõe window.DPM)
assets/wasm/               demoparser_bg.wasm (parser de demos)
assets/radars/             imagens dos radares (.webp) + radars.json (calibração)
.nojekyll                  evita processamento Jekyll no GitHub Pages
```

## Como correr

O parser WASM e os radares são carregados com `fetch`, por isso o site tem de ser servido por HTTP (abrir `index.html` com duplo clique não funciona).

```sh
cd universal-game-review
python3 -m http.server 8000
# abrir http://localhost:8000
```

## Publicar no GitHub Pages

1. Cria um repositório e envia todos os ficheiros desta pasta.
2. Em Settings → Pages, escolhe a branch `main` e a pasta `/ (root)`.
3. O site fica disponível em `https://<utilizador>.github.io/<repositório>/`.

## Como usar

1. Escolhe um jogo e cria um projeto.
2. Importa um vídeo (mp4/webm) ou uma demo `.dem`.
3. Na demo, espera a leitura (a página pode ficar parada alguns segundos; demos grandes ~200 MB demoram mais e usam bastante memória, por isso usa um PC).

## Notas técnicas

- Posições amostradas a 4 vezes por segundo (a cada 16 ticks) e interpoladas na reprodução.
- Radar: `px = (X - pos_x) / scale`, `py = (pos_y - Y) / scale`, sobre imagens de 1024×1024. O piso inferior usa o limiar de altitude de `radars.json` (`th`).
- Os dados do navegador podem ser apagados pelo utilizador ou pelo sistema: a exportação de cópias de segurança está prevista (fase 6).

## Créditos e licenças

- Parser de demos: [`@counterstrat/demoparser`](https://www.npmjs.com/package/@counterstrat/demoparser) (MIT), baseado no demoparser2 de LaihoE.
- Imagens de radar e calibração: extraídas do repositório [MurkyYT/cs2-map-icons](https://github.com/MurkyYT/cs2-map-icons). Os radares são conteúdo da Valve; este projeto não é afiliado nem aprovado pela Valve. Uso pessoal.

- **Zoom no mapa**: roda do rato (centrado no cursor) ou botões 🔍− / 1× / 🔍+ no menu (até 8×); com o cursor ✋, arrastar move o mapa quando há zoom (também com o botão do meio do rato).
- **Layout em colunas**: jogadores, maquete, notas e menu à esquerda; jogadores, nota aberta e logs à direita. Os painéis não ficam por cima uns dos outros: os cartões dos jogadores encolhem e fazem scroll quando o espaço é pouco.
