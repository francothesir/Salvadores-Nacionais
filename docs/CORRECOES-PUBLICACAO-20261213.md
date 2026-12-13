# Controles, céu e recuperação de carregamento

Esta atualização parte do merge do PR #52 (`58d4b8a`). Preserva a simulação, os comandos, o áudio e os masters aprovados.

## Paisagem com toque

A arena ocupa uma tela central, separada dos dois trilhos de controles. O HUD fica acima dela. A projeção usa o aspecto real dessa tela e escala uniforme; o enquadramento mantém os dois lutadores dentro da arena nos cantos, saltos e agarrões. Os alvos de toque permanecem com pelo menos 44 px, inclusive pressionados, com canhoto, botões maiores e áreas seguras do aparelho.

`tools/qa-touch-safe-arena.mjs` reproduz o problema anterior e verifica 17 cenários em 844×390 e 667×375, incluindo salto duplo por toque, pega/soltura, ataques, treino, Questionar, tutorial, pausa e rotação. A normalização dos validadores considera a largura lógica efetiva da arena.

## Céu de Belém

O compositor cobre as junções subpixel do reflexo superior e lateral com os pixels opacos da própria borda. A pintura não é esticada nem regenerada. A repetição horizontal também cobre o terceiro trecho quando o zoom abre mais o cenário.

`tests/browser/belem-sky.test.mjs` reproduz as duas linhas do compositor anterior na câmera publicada, com antialiasing de GPU por ANGLE/SwiftShader e limites de detecção preservados. Exige RGB/alpha zero no compositor corrigido em 15 combinações de zoom e sacudida, com backend padrão e SwiftShader, tanto no contexto normal quanto no contexto CPU (`willReadFrequently`): 60 avaliações. A CPU pode alinhar as bordas sem manifestar o defeito anterior, por isso o controle negativo exige explicitamente GPU e confirma o dispositivo e seus recursos. A revisão local também comparou o céu real, pixels fora das junções e capturas nativas com a câmera do caso publicado. Os arquivos de arte permanecem intactos.

## Carregamento recuperável

O transporte limita concorrência, reserva capacidade para desenhos essenciais e impõe prazo à fila, transferência e corpo da resposta. Falhas transitórias têm tentativas finitas com espera; `Retry-After` é respeitado. Nova tentativa de fetch evita reutilizar uma resposta de erro em cache.

Workers têm fila e prazo de decodificação. Um worker sem resposta é encerrado, trabalhos pendentes são liberados e o caminho principal pode entregar o bitmap nativo. Resultados tardios são descartados e seus bitmaps fechados. Cancelar ou trocar a seleção impede que a geração antiga reative sprites.

O cache protege a ação demandada e o corpo realmente visível, inclusive enquanto a próxima animação aguarda. Conclusões opcionais não expulsam o corpo atual e o limite de memória não aumenta. Uma falha de aquecimento em segundo plano permite uma única nova rodada quando o jogador demanda aquela ação; falha persistente dessa rodada não reinicia a cada render.

A primeira CI desta atualização encontrou um timeout de atlas nativo na bateria de heróis. O mesmo bundle passou nas 122 ações localmente, por isso a causa exata daquela ocorrência não foi presumida. Regressões separadas reproduziram falhas concretas de recência/evicção e promoção de prioridade no cache, que foram corrigidas. A bateria registra agora checkpoints e o diagnóstico do atlas em caso de erro, mantendo o prazo e a exigência de arte nativa. O hash do HTML é coletado do documento final após o redirecionamento legado, cujo corpo pode ser descartado pelo Chromium durante a navegação.

O versus exige desenho nativo ou preview próprio da face correta de cada lutador, além de arena pintada ou poster atual. Prefere a preparação completa e permite fallback válido após cinco segundos. Se os desenhos essenciais não estiverem disponíveis, o prazo de 20 segundos termina em uma tela com **Tentar novamente** e **Voltar**; o relógio sozinho não libera a luta. Diagnósticos preservam falhas persistentes. Imagens, fontes e decodificação de cenários também têm limites e recuperação.

`tools/qa-asset-recovery.mjs` injeta 503, worker sem resposta, falha persistente e cancelamento. Verifica recuperação nativa, erro recuperável, retentativa pelo botão e avanço do mesmo combate. As respostas HTTP injetadas ficam separadas de falhas inesperadas.

## Reprodução

Validação local: **1.365 testes unitários aprovados**, sem falhas ou casos ignorados; **17 cenários de toque/layout**, **quatro cenários de recuperação de carregamento** e regressão raster em **15 combinações** aprovados. As 122 ações de heróis também passaram com os atlas nativos após a correção de cache. Capturas do céu foram repetidas com a arena nativa pronta, incluindo a câmera exata da emenda anterior. A primeira captura ainda usando poster e a primeira tentativa de oráculo de diagnóstico ficaram preservadas como histórico, sem serem apresentadas como prova nativa ou execução final aprovada.

```sh
npm test
npm run build
node tools/qa-touch-safe-arena.mjs --base=http://127.0.0.1:8925/ --output=artifacts/touch-safe
node tools/qa-asset-recovery.mjs --base=http://127.0.0.1:8925/ --out=artifacts/asset-recovery
node --test tests/browser/belem-sky.test.mjs
```

Informe `CHROMIUM_PATH` onde necessário. A CI instala Chromium e executa primeiro a regressão raster. As três regressões e as sete baterias anteriores permanecem obrigatórias; a entrega compacta mantém o limite de 900 MB. O prazo do job é de 60 minutos para acomodar a cobertura adicional.

Os testes de navegador usam Chrome com toque emulado. Não constituem certificação de aparelhos físicos ou de FPS constante. A publicação e o reteste do endereço público ficam registrados no PR e no relatório de entrega.
