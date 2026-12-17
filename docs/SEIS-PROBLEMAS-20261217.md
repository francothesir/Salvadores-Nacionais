# Correções dos seis achados — 17/12/2026

Base: PR54, commit `10aafe4cff3250d97c7e9ba1a09db460b487bd44`, sobre main `40667d0dbf21e2dccc908de8e712f8f2363c61b9`. Branch local `codex/seis-problemas-20261217`.

## Comportamento final

1. **SN-01, inicialização:** reaproveitado o getter protegido de storage do PR54. O jogo abre com armazenamento negado, navega nas opções e avisa que o progresso dura somente na aba.
2. **SN-02, persistência:** reaproveitado o armazenamento em memória do PR54, incluindo recuperação da escrita, conflitos entre abas e checkpoints. Reabrir a História na mesma aba conserva os capítulos ganhos quando a escrita falha.
3. **SN-03, desconexão:** reaproveitada a pausa/recuperação do PR54. Reconexão descarta o aperto de chegada; a retomada exige uma confirmação separada.
4. **SN-04, Djabo:** o desempate por tempo usa a fração de vida restante das duas barras. Primeira forma: `(1 + hp/maxHp)/2`; segunda: `(hp/maxHp)/2`. A transformação passa de pouco mais de 50% para 50%, sem restaurar artificialmente a vantagem. A dica distingue nocaute nas duas formas e vitória por tempo. Dano, IA, duração, hitboxes e regra de KO permanecem como na base.
5. **SN-05, conclusão:** canvas e menu touch/acessível compartilham a mesma mensagem. O último capítulo anuncia a turnê completa, o fim da fome e o final liberado na galeria; capítulos intermediários anunciam o próximo chefe.
6. **SN-06, substituição:** polling detecta identidade nova em índice ocupado; eventos de desconexão cobrem trocas entre pollings, inclusive controles do mesmo modelo. O estado anterior é descartado e botões já pressionados no controle substituto não confirmam sua atribuição. A perda ocorrida durante VS é preservada até o primeiro tick da luta. O slot do outro jogador permanece atribuído.

As correções de sprites e apresentação já existentes no PR54 foram preservadas. Nenhuma arte foi regenerada.

## Validação

Os testes `tests/unit/six-findings.test.js` exercitam os achados e limites: inicialização real do app com getter negado, Djabo dos dois lados, primeira/segunda forma, KO simultâneo, reset de round, oito finais, substituição com botões pressionados, VS e controle não atribuído. Os testes `release-readiness.test.js` mantêm a cobertura de progresso, quota, checkpoints e desconexão do PR54.

`tools/smoke-six-findings.mjs` verifica a build em Chromium isolado, com fixtures diagnósticas e Gamepad API simulada; salva imagens e JSON em `artifacts/seis-problemas/browser`. Não é uma campanha jogada manualmente e não modifica o save do navegador do usuário.

Resultado final e caminhos de evidências serão registrados em `RESULTADO.md` após a execução. A revisão independente aprovou o escopo de lógica após o reteste da substituição durante VS (35 testes aprovados). Controles/celulares físicos e balanceamento humano não fazem parte dessa certificação.
