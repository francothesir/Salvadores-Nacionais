# Salvadores Nacionais — resumo do jogo

**O que é:** jogo de luta 2D um contra um, em estilo HQ, numa turnê pelo Brasil.
Oito heróis fazem eventos de rap contra a fome e enfrentam políticos vilões
com poderes, de Belém até o inferno. Primeira luta: Capeta Zanata, em Belém
(Ver-o-Peso); chefe final: Djabo. Desenho completo em
[docs/MODO-HISTORIA.md](../docs/MODO-HISTORIA.md).

**O que o jogador deve sentir:** controle imediato e golpes com peso. Cada herói
se joga de um jeito diferente.

## Sistema comum

- Simulação fixa a 60 quadros por segundo; cada golpe tem preparação, impacto e recuperação.
- Botões: Leve, Médio, Forte, Especial (direção muda o especial), Ginga, Agarrão, Super.
- **Defesa no botão de Ginga:** em pé, agachado e no ar (no ar gasta 1,5× de Ginga). Golpe baixo pede
  defesa agachada, golpe de cima pede defesa em pé. Defender nos 3 quadros antes do golpe é Defesa
  Perfeita. Segurar para trás também defende. Agarrão vence a defesa.
- **Golpes de sequência:** → ← + Leve e ↓ → + Médio, dois por herói.
- **Dificuldade:** Fácil, Normal e Difícil mudam o nível da CPU e o dano de cada lado. Contra heróis a CPU
  bate mais a cada nível (dano da CPU 0,6 · 0,85 · 0,65 com IA bem mais forte no Difícil); contra os chefes vale
  a tabela própria de cada capítulo (`bossDmg` em `src/data/system.js`).
- **CPU:** usa o kit inteiro: golpes no ar, Golpe Blindado contra pressão, defesa na altura certa (mais no Difícil),
  guarda Super para o de 3 barras e evita repetir o mesmo golpe. Cada herói tem um plano próprio (`mech.aiPlan`);
  o Ryuchi decide dentro da Postura quadro a quadro (`mech.aiHold`).
- **Modos:** História (a turnê completa em 7 capítulos, de Belém ao inferno, com o final em que a fome acaba no mundo), Versus CPU, **Versus 2 jogadores** (dois controles, ou controle e teclado) e Treino com lista de combos.
- **Combo aéreo (estilo Marvel vs Capcom):** todo golpe que levanta o rival (Gancho, Lua Crescente, Joelhada,
  Três Cortes, especiais turbinados que levantam) abre combo aéreo: segurar ↑ no acerto = pulo alto atrás dele
  (golpes que sobem junto, como a Lua Crescente, descem rápido e deixam pular ao tocar o chão). No ar o combo
  é livre: qualquer golpe aéreo que acertou emenda em qualquer outro. Limite: 6 acertos no ar (o que levanta +
  até 5), gravidade maior e dano menor a cada acerto. Um pulo só: ninguém tem pulo extra no combo.
- **Gancho:** alcance maior (~290 entre os centros; antes ~220).
- **Empurrão na defesa:** Leve + Médio defendendo afasta o atacante (1 gomo de Ginga).
- **Rolamento:** botão de golpe ao cair levanta rolando (não vale em queda forte).
- **Garra:** com pouca vida, o lutador recebe menos dano.
- **Tontura:** apanhar muito em sequência deixa tonto; a barra aparece sob a Ginga.
- **Defesa no ar** segura um golpe por pulo. **Agarrões seguidos** dão imunidade crescente ao levantar.
- **Golpes de apertar repetido:** Pressão Nacional (Franco) e Spray (Chapuh) ganham acertos apertando Especial.
- Combos: Leve → Médio → Forte → Especial → Super. O dano cai em combos longos
  (100, 100, 80, 70… até 10%) e há limite de golpes no ar.
- **Ginga (6 gomos):** defender gasta Ginga a cada golpe;
  Arrancada (1 gomo com →→ na defesa, 3 cancelando um golpe), Golpe Blindado (1), Especial
  Turbinado (2). Zerou: Sem Fôlego — toma dano na defesa e fica mais tempo travado.
- **Super de 3 barras vale mais:** +25% de dano e, no combo, nunca cai abaixo de 80% (o de 1 barra cai até 50%).
  A barra enche mais rápido (0,1 por dano causado, 0,06 por dano recebido).
- **Super (3 barras):** o botão de Super solta o mais forte que a barra permite (o grande com 3
  barras, o pequeno com 1 ou 2). ↓ + Super solta sempre o pequeno, para economizar.

## Heróis

| Herói | Como bate | Mecânica | Supers (↓+P, 1 barra · P com 3 barras) |
|---|---|---|---|
| Franco, The Sir! | Leve e Médio com as mãos; **Forte é o flash da câmera** (em pé, agachado e no ar) | **Compasso:** 2 especiais diferentes conectados liberam o FINAL (turbinado grátis, +25% de dano) | Explosão de tinta (balão “pintei”) · **Obra-Prima:** pinta o rival com o pincel e o joga para dentro de uma tela |
| Belga | Soco-inglês; **chutes:** → + Forte Chute Giratório, ← + Forte Joelhada (levanta) | **BPM:** cada acerto sobe o ritmo (até 4): −1 quadro de recuperação e +3% de dano por nível | Disco Duplo (3 discos) · **Vinil Fatal:** pula para trás e arremessa 7 discos serrilhados |
| Majis | Guitarra | **Tremor:** especiais de guitarra acumulam tremor (lentidão); com 3, o rival fica atordoado | Feedback · **Terremoto:** toca a guitarra e o chão treme no cenário inteiro |
| Trunks | Chutes; **Forte é a mordida** com os super dentes | **Chamada:** marca o chão sob o rival; o ataque cai 2,5 s depois | **A Ligação:** uma ambulância despenca e explode em cima do rival · **Legião de Cães:** 8 cachorros atravessam a tela |
| Ryuchi | Espada samurai; **Leve três vezes = Três Cortes** | **Postura da Lâmina:** carrega o Fio em 3 níveis; corte instantâneo e contra-ataque | Agudo · **Agudo Supremo:** um agudo com a voz que estoura o rival e tudo em volta |
| M'Dep | Botas grandes; **Forte é a Pisada Bottega**; **socos:** → + Forte Cruzado, ← + Forte Upper de Esquerda (levanta), ← + Médio Jab Duplo | **Rajada:** Embalo emenda um especial em outro; pulo duplo e mergulho | Rajada Curta de AK · **Rajada de AK-47** |
| Chapuh | Lata de spray; **Médio é o jato de spray preto** de média distância; **Especial é o Rajadão de Pichação**, de longo alcance; ↓+Especial joga a bola de tinta que deixa poça | **Tinta e Pinscher:** poças fazem escorregar; cachorro ajudante com tempo de volta | Grafite Total · **Ataque do Pinscher:** o cachorro vem correndo e ataca |
| Dney | Glock: atira de longe, coronhada de perto e de média distância | **Munição:** 6 balas que voltam sozinhas (1 a cada 2,5 s), recarga manual, a última é o Tiro Certeiro | Descarrega · **Olhar Laser:** laser que sai dos olhos |

**Chefe — Capeta Zanata:** chicote de longo alcance, Laço que puxa o herói e
**Fúria** abaixo de 40% de vida (chicote 5 quadros mais rápido, CPU mais agressiva).

**Chefe — Chupetinha:** mangual de chupeta, Cuspe de Chupeta e **Sugada** (rouba 1 gomo de Ginga).
**ESTÃO ME CENSURANDO!**: ao apanhar, liga uma live; com ela no ar, 25% do dano volta como vida. O
celular sobre a cabeça dele aguenta 3 golpes; sem sinal, a live cai por 6 s. O flash do Franco derruba de uma vez.

**Chefe — Pavanassi:** **Carimbo de Decreto** proíbe por 4 s especiais, depois pulo, depois super.
**Cerca de Separação** (pula-se ou derruba com 3 golpes) e **Fiscalização de Mijo Suprema**: cabine gigante que
prende quem encosta na fila da documentação (apertar botões solta mais rápido). Perto da cabine,
**Ginga + Agarrão** faz A PERGUNTA: dano emocional, tontura e a cabine desaba.

**Chefe — Fujão:** mala na mão, Mala Arremessada, Mala Esquecida (quem corre por cima tropeça) e Carrinho
de Bagagem. **Fuga:** longe do canto, foge no segundo golpe de um combo (recarrega em 5 s); encurralado,
não foge. Sozinho perto da escada do avião, embarca e recupera 10% da vida.

**Chefe — Pai do Fujão:** bengala, Comando à Distância (capanga), Peso da Família (blindado).
**Foro Privilegiado:** os 3 primeiros golpes de cada combo fazem só 1 de dano; depois de segurar 6, o foro é
cassado por 8 s. Agarrões e supers furam. **Tornozeleira:** andando não sai da área; empurrado para fora,
leva choque (900) e fica tonto. Abaixo de 50% de vida, Vingança Paterna (+20% de dano).

**Chefe — Laranjão:** **Fake News** (duas cópias; golpe na cópia é gasto; só o verdadeiro tem sombra),
**Tarifa Suprema** (metade da Ginga e do Super gastos pelo herói vira armadura: cada carga anula um golpe,
até 3), Tuitada, Tarifaço, **THE WALL** (muralha dourada que não dá para pular, 6 golpes) e **You're Fired!**
(o herói some por 2 s e cai de volta tomando 1.500).

**Chefe final — Djabo:** duas formas. **O Político** usa um golpe de cada chefe (Carimbo, Laço, Sugada,
Mala e Muralha). Zerou a vida, ele vira **o Demônio** com a vida cheia: Tridente de Fogo, Bola de Fogo,
Coluna do Inferno (com aviso no chão) e Mergulho. **Inferno Nacional** (3 barras): fogo no chão inteiro,
menos um trecho seguro.

## Escopo integrado e produção pendente

A História enfrenta apenas os sete chefes, começando diretamente na Zanata.
Não há batalhas contra aliados na campanha. Eles colaboram nos eventos e na
mobilização; confrontos entre heróis permanecem no Versus. Há checkpoints
por encontro, galeria de finais, tutorial e menus de toque.

Os oito heróis têm sprites integrados. A Zanata tem kit completo nos dois sentidos; os outros seis chefes e quatro arenas posteriores
continuam com arte provisória; palco e banheiros têm variações funcionais.
A fila para o designer está em `docs/PRODUCAO-ARTE.md`. Vozes, acabamento
musical por arena e dois jogadores no mesmo teclado permanecem fora do escopo atual.

## Pendências conhecidas

- O equilíbrio entre personagens só foi medido com CPU contra CPU: Chapuh e Dney tiveram os melhores resultados no torneio inicial dessa medida;
  o resultado também depende da IA. Precisa de teste com pessoas.
- A sensação no controle (tempo de resposta, peso dos golpes) ainda não foi
  avaliada por um jogador.
