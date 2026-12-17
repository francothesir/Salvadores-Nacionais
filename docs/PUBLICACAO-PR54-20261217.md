# Preparação de publicação do PR54 — 17/12/2026

O head `24ccf28a681ba364e8cb35adef545333c45f0e06` apresentou seis falhas no CI em Node22.23.5. A causa inicial era o cleanup de `SN-01`: o helper restaurava globals antes de o hook do teste remover o getter que nega localStorage. As cinco falhas seguintes eram contaminação desse ambiente. As assertions da funcionalidade haviam passado; o erro era de isolamento dos testes.

O teste agora restaura o descritor original em `finally`, antes do cleanup do helper, inclusive quando uma assertion falha. Nenhuma assertion foi removida e nenhum teste foi pulado.

A main avançara para `dee54e657978c3363e237c7d1479b0904631235c`, com Rio e atualização do seletor. Essa versão foi integrada à branch, preservando os carregamentos/áudio do PR54 e as correções anteriores. O único conflito era o HTML gerado, resolvido reconstruindo-o pelo script oficial a partir dos fontes combinados.

Validação local da versão combinada, fora do Dropbox:

- Node22.23.5: **1.405/1.405 testes unitários aprovados**, sem falhas/cancelamentos/skips.
- 18/18 focados de prontidão e seis achados aprovados; fazem parte da suíte completa.
- Build oficial gerada com os oito cenários, incluindo Rio.
- Smoke dos seis achados no Chromium aprovado com Node22; sem erros de página.
- Revisão independente: 29/29 testes focados/seleção de arenas e diff aprovados.

O merge e a publicação ficam condicionados aos workflows do novo commit. Seus resultados e a confirmação HTTPS serão registrados nas evidências de entrega, sem inferir publicação a partir dos testes locais.
