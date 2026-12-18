# Estabilidade e fluidez mobile — 17/12/2026

Correções sobre a versão publicada pelo PR54 (`edc2af52`), preservando arte, regras de combate e simulação determinística de 60 Hz.

- **MOB-01:** resize conserva ponteiros ativos e direção/defesa. O gesto usa deslocamentos de tela para que mudanças de layout não criem diagonais nem descartem o primeiro arrasto. Rotação ou falta de coordenadas de tela recalibram a referência, preservando o vetor mantido. Blur, ocultação, cancelamento, perda de captura e troca de tela continuam limpando comandos.
- **MOB-02:** os pisos de tamanho são aplicados à resolução nativa antes da escala. Todos os níveis reduzem pixels, incluindo retrato e paisagem curta DPR1. `app.renderResolution` expõe resolução nativa, solicitada e efetiva. CSS, HUD nativo e regras não mudam.
- **MOB-03:** Belém registra apenas metadados na abertura e inicia imagens/preparação quando o encontro entra no VS. A apresentação aquecida no VS fica fixada para a partida: se foi necessário o poster, a arena completa que chega tarde só entra num próximo VS. Não há preload especulativo de arena em redes lentas/economia de dados.
- **MOB-04:** cliques isolados (inclusive detail=1), Enter e Espaço geram pulso na fila determinística. O clique de compatibilidade de um ponteiro observado é consumido sem gerar ação dupla; repetição de tecla não repete a ação. Um pulso não solta o mesmo botão mantido por outro dedo.
- **MOB-05:** em retrato abaixo de320px, o direcional usa96px e margens menores. A grade mantém os tamanhos dos golpes e alvos de pelo menos44px.

`tools/smoke-mobile-stability.mjs` cobre os cinco pontos no Chrome, 32 combinações de layout, resize com direção/defesa mantidas, cancel/blur, click/teclado/toque com contagem de arestas, escalas reais e carregamento bloqueado além da tolerância do VS. Está incluído no workflow mobile. Aceita `--base=URL --output=pasta` para repetir na entrega compacta/publicada.

`tools/perf-mobile-stability.mjs --baseline=URL --candidate=URL` compara cinco perfis com os mesmos assets, seed, aquecimento e encontros. Mede intervalos de rAF/callbacks, tarefas longas, ticks/s, escala efetiva e filas. CPU4/CPU6 são limitações sintéticas, não modelos de celular. Ausência de erros e testes headless não certificam tato, GPU, bateria, sessões longas ou iOS/Android físicos.

Revisão independente das alterações concluída; o risco da arena tardia foi tratado e retestado no browser. Contagens finais, medições e confirmação da publicação ficam nas evidências da entrega e workflows do commit integrado. A publicação continua condicionada à aprovação dos checks do PR e do build de Pages.

O Chromium 141/CDP fornece screenX/Y zerados no toque emulado. O cenário original de resize/dois dedos conserva esses eventos para testar o fallback. Somente o cenário do primeiro arrasto fornece coordenadas de tela por fixture quando observa 0/0, registrando os valores originais; Chrome 159 foi validado sem injeção. No fallback sem coordenadas de tela, o primeiro movimento após resize recalibra a referência e os seguintes respondem normalmente. Rotação e ocultação também têm fixtures explícitas.
