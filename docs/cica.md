# Ciça em Salvadores Nacionais

Ciça usa o microfone de perto, avança com um buquê de rosas e controla o espaço com o extintor. A música é Ser a Ciça, já presente no catálogo do jogo.

Para abrir o treino contra Belga, execute `npm run build`, sirva a raiz do projeto por HTTP e abra `/dist/salvadores-nacionais.html?audioLab=cica`. F1 mostra as caixas de colisão.

## Comandos

As direções consideram a personagem olhando para a direita. Inverta esquerda e direita ao mudar de lado.

| Tecla padrão | Código | Golpe |
| --- | --- | --- |
| J | 5L | Alô, BH |
| K | 5M | Microfonada |
| L | 5H | Buquê de Rosas |
| ↓ J | 2L | Passinho |
| ↓ K | 2M | Chute Rasteiro |
| ↓ L | 2H | Gancho do Palco |
| ↘ L | 3H | Rasteira |
| → K | 6M | Batida de Cima |
| J, K ou L no ar | jL, jM, jH | Aéreo leve, médio ou forte |
| O | throw | Agarrão |
| U + L | blindado | Golpe Blindado |
| I | 5S | Jato em Pé |
| ↓ I | 2S | Jato Rasteiro |
| → I | 6S | Extintor Voador |
| → L | 6H | Chuva de Rosas |
| ← I | 4S | Gancho de Extintor |
| →, depois ← J | c1 | Boom Bap, duas batidas |
| ↓, depois → K | c2 | Rosas no Chão |
| ↓ P | SA1 | COZINHAR NO BEAT, uma barra |
| P com três barras | SA3 | Muito quente pra você?, três barras |

No desafio **Extintor Aéreo**, acerte ← + I de perto, segure ↑ para acompanhar o adversário e aperte J, K e L no ar.

Com pelo menos uma barra, ↓ + P usa uma barra mesmo se o medidor estiver cheio. Ciça mistura o microfone na panela e arremessa três porções de cozido. Com três barras, P acende o isqueiro. O fogo atinge até quatro vezes de perto. O extintor voa em seguida e também alcança quem ficou fora das chamas.

## Animação e efeitos

O perfil de seis quadros cobre 22 golpes, 19 estados e uma variante da recuperação para trás. Cada tira tem 3.000 × 500 pixels e sua prévia animada tem 768 × 128. As 252 células compartilham a mesma referência de apoio, com escala de execução de 0,826 e pés em y = 456. A recuperação parte das costas, recolhe as pernas e traz os pés ao chão antes de levantar. A direção do deslocamento vem da simulação.

A passada alterna a perna que recebe o peso, com o ritmo ligado à distância percorrida. O recuo inverte a sequência. Quando a colisão desloca Ciça ou Franco em repouso, os pés acompanham o corpo sem alterar o estado do lutador.

A tira `beat` reúne o extintor, duas porções de cozido e três quadros de fogo. Ela e as tiras de fumaça, pétalas e microfone ficam em `production/sprites/final/cica-fx`. Os arcos, pulsos, brilhos e rastros são desenhados em `src/render/cica-art.js` conforme os quadros ativos e os disparos. O som do jato depende de acerto confirmado. Defesa, impacto, poeira e pausa de contato usam também os efeitos comuns do motor.

## Validação

```sh
node --test tests/unit/cica.test.js tests/unit/training-footwork.test.js
node tools/combos-check.mjs cica
node tools/audit-sprite-scale.mjs cica
npm run check:campaign
npm test
npm run build
```

A auditoria mede todo o contorno visível, inclusive a mão e o microfone levantados na vitória. Para conferir a estatura em relação aos demais personagens, use o teste de postura em `tests/unit/comic-ui.test.js`.
