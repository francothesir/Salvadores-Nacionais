# Combate responsivo e regressões — 12/12/2026

Esta entrega acrescenta as correções de combate à PR #52, sobre `c68e06e0d33980076da858e03486ec9f27c76d40`. Os efeitos, músicas, opções de áudio e arquivos de arte desse head são preservados. O relatório de origem está no workspace em `revisoes/2026-12-12-responsividade-bots/RELATORIO.html`.

## Correções por achado

| Achado | Implementação e condição de reteste |
| --- | --- |
| RESP-01 | Filas por fonte conservam pressões, solturas, direções, dois toques e atalhos entre ticks. A captura é independente dos apertos dos menus. Teclado, toque e controles passam pela mesma representação lógica. Pausa, troca de tela e perda de foco limpam entradas antigas. A limpeza do toque não apaga uma pressão nova do teclado. |
| COMB-01 | Os leves calibrados usam um único envelope por frame, baseado na referência direita aprovada, nos dois sentidos. As imagens de esquerda continuam próprias. Testar hit/whiff e limite estrito em ambos os slots e direções. |
| COMBO-01 | Cada sequência de acertos tem uma identidade. O desafio recusa um novo combo, inclusive quando ele começa e acerta no mesmo tick. O executor espera uma nova instância do movimento, prepara o cancelamento no hitstop e reconhece a ordem dos movimentos direcionais durante o congelamento. Não foi necessário aumentar o hitstun de Belga ou Trunks. |
| RESP-02 | O salto usa a borda guardada e sua direção. A entrada é consumida ao saltar; não provoca pulo duplo involuntário. Vale na recuperação, guarda, pouso e perseguição do launcher. |
| RESP-03 | A duração da pressão de defesa usa tempo de simulação. A janela perfeita não expira durante hitstop ou freeze global. Soltar e reapertar continuam criando uma nova pressão. |
| DANO-01 | Acerto, chip e armadura compartilham os multiplicadores de dificuldade, atacante e defensor. Scaling, counter e guts continuam específicos do acerto. Chip sem burnout e armadura mantêm suas proteções não letais. |
| SUPER-01 | O primeiro lançamento de Libera Tudo! mantém o alvo no ar até a segunda explosão. Dano, custo e tempos das explosões foram mantidos. Confirmar dois hits contínuos a 160/175/280. |
| SUPER-02 | Descarrega exige ao menos uma bala. Falta de munição não gasta Super nem congela a luta; há aviso de recarga e o botão de disponibilidade considera o recurso. Sem munição, um tiro comum vira clique sem comprar um Turbo inexistente. |
| BAL-01 | A CPU de M’Dep usa Embalo para cancelar um especial confirmado em outro, por comandos normais e pagando o recurso. A CPU também evita selecionar Descarrega vazio em confirmações. O laboratório separa seis políticas, slots e seeds; não transforma estatística de bot em ranking humano. |
| BAL-02 | A CPU reage às áreas visíveis de fogo do Inferno Nacional e procura um espaço livre, respeitando o tempo de reação do nível e sequências já comprometidas. Não lê o sorteio oculto do chefe. Preservadas as duas formas e os números de vida/dano dos chefes. |
| RECURSO-01 | Compras de Ginga exigem saldo suficiente. Gastar exatamente o saldo ainda inicia burnout. Turbo indisponível executa o especial comum; não permite crédito de recurso. |
| QA-01 | Gravação v2 contém estado completo, referências seguras aos callbacks versionados, aliases de entidades, RNG antes de cada step e checksum por step. Há replay de partidas iniciadas no meio da luta e fronteiras de reset. Dados v1 ou gravados sem beforeStep continuam explicitamente de análise. |
| PERF-01 | Resolução interna mobile diminui apenas após perda sustentada de quadros, tem piso e recuperação lenta. HUD, posições, hitboxes e simulação continuam independentes da resolução. Lacunas de aba em segundo plano não alteram a qualidade. Medir primeira exposição e repetições separadamente; este mecanismo não promete eliminar todo pico de GPU/OS. |

## Validar e repetir

```sh
npm test
npm run build
node tools/combat-lab.mjs response
node tools/combat-lab.mjs probes
node tools/combat-lab.mjs tournaments
node tools/combat-lab.mjs campaign
node tools/smoke-combat-fixes.mjs
node tools/replay-playtest.mjs gravacao-exportada.json
```

O laboratório escreve em `artifacts/combat-fixes/lab`. Os bots de pressão, zona e defesa usam observações com atraso de 12/16/18 frames e produzem entradas lógicas. A CPU existente é uma coorte separada. Probes sintéticos iniciam golpes diretamente e não medem latência física. Os testes de combos executam as rotas com comandos e defesa após o primeiro hit, em 8 alvos, 2 slots e 3 distâncias.

Na distância de contato de 160/175, os 33 combos precisam funcionar contra os oito alvos dos dois lados. Em 240, whiffs de alcance curto são esperados e reportados separadamente. Não alongar hitboxes para forçar todos os combos em qualquer distância.

O replay recusa divergência. Ele precisa da mesma versão das regras e do elenco; não executa código vindo do JSON. A captura é opt-in e não avança RNG. O snapshot preserva referências compartilhadas usadas por barreiras e contadores de colisão. Os controles e callbacks de UI não são parte do estado de combate.

## Balanceamento e limites de aceite

O problema identificado na campanha incluía uma lacuna de contrajogo dos bots: eles ignoravam o trecho sem fogo. Corrigir esse comportamento fornece um teste mais útil antes de reduzir o chefe. O mesmo vale para a baixa utilização de Embalo. Nesta entrega, não há redução geral de vida/dano para forçar 50% de vitórias.

Os dados estratificados e a comparação antes/depois ficam em `docs/COMBATE-RESULTADOS-20261212.json`. Resultados de bots não certificam equilíbrio, diversão ou dificuldade para pessoas. Playtest humano e controle/celular físicos continuam condições de aceite da versão final. A validação de navegador é Chrome headless em Mac, com toque e viewport emulados; não é certificação de Android/iOS ou de latência comando→imagem.

O teste de performance cobre amostras curtas, inclusive primeiras exposições. Estabilidade da lógica a 60 ticks/s não equivale a 60 imagens uniformes por segundo. Ainda é necessário medir uma partida longa no hardware-alvo e revisar p95/p99, tarefas longas e memória. A qualidade adaptativa é uma proteção limitada, não substitui essa medição.
