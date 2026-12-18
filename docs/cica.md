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
| I | 5S | Extintor |
| ↓ I | 2S | Jato Rasteiro |
| → I | 6S | Chuva de Rosas |
| ← I | 4S | Sobe o Som |
| →, depois ← J | c1 | Boom Bap, duas batidas |
| ↓, depois → K | c2 | Rosas no Chão |
| ↓ P | SA1 | Coro de BH, três microfones por uma barra |
| P com três barras | SA3 | Mina Quente, cinco jatos |

## Animação e efeitos

O perfil de seis quadros cobre 21 golpes, 19 estados e uma variante da recuperação para trás. Cada tira tem 3.000 × 500 pixels e sua prévia animada tem 1.440 × 240. As 246 células usam 125 desenhos distintos, com a mesma escala de execução de 0,826 e apoio em y = 456. A recuperação parte das costas, recolhe as pernas e traz os pés ao chão antes de levantar. A direção do deslocamento vem da simulação.

As tiras de fumaça, pétalas e microfone ficam em `production/sprites/final/cica-fx`. Os arcos, pulsos, brilhos e rastros são desenhados em `src/render/cica-art.js` conforme os quadros ativos e os disparos. O som do jato depende de acerto confirmado. Defesa, impacto, poeira e pausa de contato usam também os efeitos comuns do motor.

## Validação

```sh
node --test tests/unit/cica.test.js
node tools/combos-check.mjs cica
node tools/audit-sprite-scale.mjs cica
npm run check:campaign
npm test
npm run build
```

A auditoria mede todo o contorno visível, inclusive a mão e o microfone levantados na vitória. Para conferir a estatura em relação aos demais personagens, use o teste de postura em `tests/unit/comic-ui.test.js`.
