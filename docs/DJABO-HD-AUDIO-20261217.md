# Djabo HD e validação de áudio — 17/12/2026

Integração sobre `a8648f9dbafac4bfb793cbf6c0279a22b8f19363`, preservando as correções de campanha e controles já publicadas na branch do PR54. Nenhuma imagem ou áudio foi regenerado. Novas imagens e edições artísticas devem usar exclusivamente ChatGPT Image; Higgsfield não deve ser usado.

## Carregamento

O Djabo preparava indiscriminadamente corpos e posters de ambas as formas, além de aquecer os arquivos comprimidos de movimentos ainda não utilizados. O limite de um atlas por pack também descartava poses comuns antes de sua reutilização.

A preparação agora limita as poses de entrada de cada forma e sentido, os posters e o FX de transformação. Demais movimentos carregam sob demanda. Cada forma compartilha quatro atlas entre seus dois sentidos: oito atlas corporais no total, aproximadamente 216 MiB de pixels RGBA, excluindo posters, FX, herói, transitórios e cópias da GPU. A pose atualmente solicitada tem prioridade na fila; prioridades anteriores permanecem compatíveis. O prazo de decode começa no despacho ao worker, evitando desativar um worker saudável por espera na fila.

Uma comparação automatizada em Chromium 158 headless, 1280×720, confrontou a build original `10aafe4` com a candidata, usando os mesmos arquivos de arte, seed e encontro Dney/Djabo no Inferno. A fixture reduz a vida do chefe para que o próximo golpe normal acione a transformação; **não é uma conclusão manual da campanha**.

| Medida, 22 segundos por variante | Original | Candidata |
| --- | ---: | ---: |
| Requisições de recursos do Djabo | 433 | 98 |
| Bytes de recursos do Djabo | 697.754.164 | 133.672.690 |
| Decodes corporais/FX do Djabo | 250 | 89 |
| Quadros com pose pedida em HD, forma 1 | 77,3% | 90,6% |
| Quadros com pose pedida em HD, forma 2 | 75,0% | 88,5% |
| p99 do intervalo de RAF | 16,8 ms | 16,8 ms |
| Long tasks após entrada na luta | 0 | 0 |
| Erros de página / worker desativado | 0 / não | 0 / não |

A preparação VS levou 3.344 ms / 1.656 ms nessa execução. A repetição final da candidata coincidiu parcialmente com os checks de build/testes, logo não é uma medição isolada de desempenho. Leituras locais anteriores variaram; esses números não equivalem a uma certificação de rede ou hardware. A maior sequência medida de prévia/pose ainda indisponível caiu de 150 ms para cerca de 84 ms. **Permanece uma prévia curta no primeiro uso de algumas ações; não há garantia de HD integral em todos os quadros.**

No reteste visual, as duas formas e o golpe Inferno Nacional apareceram em HD. A indisponibilidade posterior da conexão do navegador impediu nova sessão manual. Os arquivos locais de produção também estavam sujeitos à hidratação do Dropbox; o benchmark acima usou 974 arquivos materializados fora do Dropbox, com SHA de blob conferido contra a origem. Esse subconjunto é somente um laboratório de teste, não uma distribuição completa do jogo.

Uma tentativa de compartilhar o orçamento entre as duas formas foi descartada: podia expulsar a transformação preparada. O limite final continua separado por forma.

## Áudio

Foi capturada a soma real dos nós conectados à saída do AudioContext em uma cena diagnóstica do jogo, antes do volume físico do sistema, sem microfone. Um trecho de 20,053 s a 48 kHz estéreo apresentou pico linear 0,56280 (aproximadamente −5,0 dBFS), RMS 0,05041 e zero amostras acima de ±1 antes da codificação PCM. Isso só vale para esse trecho; não certifica todas as combinações de sons nem substitui escuta.

A captura de loopback do computador não está disponível para o modelo desta sessão. Um modelo local Qwen2-Audio de quatro bits foi testado com controles conhecidos e com o WAV real. Ele inventou música em silêncio digital; sua análise foi **reprovada na calibração** e não foi usada para aprovar timbre, inteligibilidade, mixagem ou estética. Os pesos temporários foram removidos após o teste para devolver espaço em disco. Não houve upload do WAV a um serviço de áudio.

As sete arenas tiveram cerca de 20 segundos de mix real capturados cada (140,032 s no total), com Dney/Djabo e transformação. Nenhuma captura apresentou amostras acima de ±1; os picos ficaram entre −4,74 e −4,03 dBFS. É medição de sete trechos diagnósticos, não aprovação auditiva nem teste de todas as combinações possíveis.

**AUDIO-01 corrigido:** um 503 na primeira carga envenenava o cache da arena, deixando a trilha ausente mesmo depois da recuperação da rede. Apenas packs completos entram no cache definitivo. Uma tentativa por ativação impede requisições repetidas a cada tecla; retomar ou dessilenciar após erro permite nova tentativa. As fontes parciais são desmontadas antes da recuperação, para não duplicar camadas. A seleção por token continua descartando o estado tardio de outra arena. Três novas regressões unitárias e dois cenários executados no Web Audio real do Chromium confirmaram recuperação total/parcial, com seis requisições em cada caso e sem fontes duplicadas.

Não foram aplicadas mudanças arbitrárias de volume, compressão ou substituição de efeitos a partir da análise auditiva inválida. A escuta crítica confiável e a revisão da mixagem permanecem bloqueadoras de lançamento. A demonstração pública oficial NVIDIA Audio Flamingo 3 também foi consultada, mas estava indisponível por erro de build; nenhum WAV foi enviado.

## Validação e limites

- Revisão independente inicial: 49 testes focados aprovados; revisão adicional do prazo por despacho: 17 aprovados.
- Integração com os achados recentes da campanha: 28 testes focados aprovados, incluindo regressões do Djabo, prioridades, cancelamento, timeout ativo, retry e controles/campanha.
- A primeira suíte ampla encontrou 33 falhas no checkout parcial por arquivos/fontes de arte e dependências de exportação ausentes. Depois de apontar o laboratório para a cópia completa já materializada, a integração final passou **1.401/1.401 testes unitários**, sem falhas, cancelamentos ou casos pulados (69,26 s). A build oficial completa também foi gerada com o roster e as sete arenas. Os checks remotos devem ser conferidos no PR.
- A campanha manual anterior foi concluída sob as regras daquela build; a fixture desta revisão não conta como outra campanha manual, nem certifica a nova regra de desempate integrada posteriormente.

**Veredito: lançamento público ainda não aprovado.** A redução do atraso HD está implementada e medida. Permanecem a escuta crítica confiável, a aprovação de áudio e a confirmação dos checks remotos da build integrada. A nota crítica anterior de 72/100 continua provisória; as correções técnicas não substituem nova avaliação completa.
