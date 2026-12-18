# Correções de quatro achados visuais — 17/12/2026

Base inicial: c20825103384dcf5bee004244ebb78ce88b40243. Atualização mobile do PR59 integrada por dbf7c0391d9ef07b3969a10e69eee9083e62389e. Áudio, trilhas e correções de controles/desempenho preservados.

## C-01 / C-02 — anatomia e apoio das poses baixas

Três tiras foram redesenhadas com o gerador integrado `image_gen`, usando poses neutras do próprio personagem como referência: `chupetinha/defesa-agachado`, `pai-fujao/agachar` e `pai-fujao/defesa-agachado`. Mantêm 6 células de 500×500 e o perfil físico existente. Não há escala anisotrópica do corpo.

As fontes geradas em 3×2 (células de 512px) foram normalizadas isotropicamente para 500px e registradas pela sola/bengala no plano nativo. Chupetinha usa ordem 0..5; Pai guarda usa [0,5,1,4,2,3]; Pai agachar preserva as células 0/1 originais e usa geradas [3,4,5,2] nos índices 2..5. Isso remove a subida indevida 2→3 e mantém a entrada descendente e a pose final baixa. A ordem é visual, sem alterar tempos/comandos/hitboxes.

Fontes selecionadas: `production/sprites/source/chupetinha-v3/originais/defesa-agachado/revisao-proporcoes-20261217.png` e as correspondentes `pai-fujao-v1/originais/{agachar,defesa-agachado}/revisao-proporcoes-20261217.png`. Os PNGs canônicos estão em `tiras/`; os registros dessas três animações usam master nativo de 500px, sem inventar detalhe por upscale para 768. Mestres históricos anteriores permanecem preservados. Runtime-manifests, hashes por quadro e posters de carregamento foram sincronizados. As prévias de 768×128 usam `createMotionPreview` versão 2, com decode RGBA completo e a receita oficial reprodutível entre ARM/x64; o verificador do pacote exige sua derivação exata do master. Os prompts estão em `PROMPTS-CORRECOES-VISUAIS-20261217.json`.

## C-03 — Rio

O fundo opaco/fade foi substituído por skyline com alpha real e céu pintado independente. O fragmento de árvore cortado que entrava pela borda superior/esquerda foi removido integralmente; marcos, palmeiras, rua e calçadão permanecem reconhecíveis. A pintura tem pequenas diferenças da regeneração/registro; não é alegada identidade pixel a pixel.

O skyline gerado em 1998×787 foi ampliado uniformemente por 1,3013013 e recortado apenas no padding transparente para a janela de 2600×810, fixando a base da rua em 810. O céu de 2600×1080 tem textura completa, não um crop estreito ampliado. A câmera dinâmica e a altura física do pulo permanecem inalteradas. As fontes PNG e os parâmetros de registro constam de `production/stages/rio/source/` e do manifesto. Miniatura atualizada.

## C-04 — Djabo

As duas formas recebem limite vertical de apresentação 660, compatível com o tridente. A forma política usava 580; o demônio já usava 660. As curvas de seguimento, safeTop, gravidade, pulo e controles não mudam. O controle negativo apresentou topo -16,7 no salto político real; a correção mantém margem acima da área segura.

## Validação anterior à publicação

- Revisão independente da direção artística: seis desenhos por tira e comparações nos dois sentidos, composição do Rio e replays do jogo.
- Trajetória de agachar do Pai: 36 ticks, índices 0..5 em ordem, y=0, sem prévia, retenção final correta nos dois sentidos.
- Guardas por teclado nos dois sentidos; salto duplo real M'Dep 564,82 no Rio sem a antiga faixa; salto normal político 291,7 em retrato com tridente inteiro e zoom ~0,95016.
- 1.434 testes unitários passaram, incluindo controles de alpha/apoio/progressão de crouch e limite independente do tridente. Atlas/posters continuam com alpha verdadeiro e células completas.

A validação da publicação é registrada no relatório externo do projeto após o deploy. Testes de navegador e inspeção de imagens não certificam todo hardware ou playtest humano.


## Complemento C-03 — cobertura em pixels do Canvas

O reteste público de 235ba1be revelou uma linha raster de um pixel no Rio em paisagem (Canvas de 581×320, zoom 0,79139), distinta da antiga copa/faixa já removida. O underpaint de 4 unidades do mundo cobria menos de um pixel físico nessa projeção.

As junções agora recebem 2 pixels físicos por lado, calculados pela transformação real do Canvas; a borda superior repete os texels da primeira linha em vez de deslocar a pintura inteira. A mesma cobertura vale para as reflexões laterais dos cenários. As imagens, posições de cenário, física e curvas da câmera permanecem preservadas.

Regressão de Canvas: 216 configurações em raster padrão/SwiftShader e CPU, nas três dimensões de pintura usadas pelos mapas. Erro máximo corrigido 0; o controle congelado de 235ba1be reproduz o defeito (máximos 57/52 nos dois rasterizadores acelerados). A regressão anterior de Belém também passou, assim como 1.445 testes unitários. O teste novo integra o smoke completo de publicação. A comparação da pintura real nos saltos simples/duplo em 581×320 foi aprovada pela direção artística; falta sua confirmação após a republicação.
