# Correções de quatro achados visuais — 17/12/2026

Base de integração: c20825103384dcf5bee004244ebb78ce88b40243. Áudio/trilhas e demais assets preservados.

## C-01 / C-02 — anatomia e apoio das poses baixas

Três tiras foram redesenhadas com o gerador integrado `image_gen`, usando poses neutras do próprio personagem como referência: `chupetinha/defesa-agachado`, `pai-fujao/agachar` e `pai-fujao/defesa-agachado`. Mantêm6células500×500 e o perfil físico existente. Não há escala anisotrópica do corpo.

As fontes geradas3×2 (células512px) foram normalizadas isotropicamente para500px e registradas pela sola/bengala no plano nativo. Chupetinha usa ordem0..5; Pai guarda usa[0,5,1,4,2,3]; Pai agachar preserva as células0/1 originais e usa geradas[3,4,5,2] nos índices2..5. Isso remove a subida indevida2→3 e mantém a entrada descendente e a pose final baixa. A ordem é visual, sem alterar tempos/comandos/hitboxes.

Fontes selecionadas: `production/sprites/source/chupetinha-v3/originais/defesa-agachado/revisao-proporcoes-20261217.png` e as correspondentes `pai-fujao-v1/originais/{agachar,defesa-agachado}/revisao-proporcoes-20261217.png`. Os PNGs canônicos estão em `tiras/`; os registros dessas três animações usam master nativo500px, sem inventar detalhe por upscale para768. Mestres históricos anteriores permanecem preservados. Runtime-manifests, hashes por quadro e posters de carregamento foram sincronizados. As prévias768×128 usam `createMotionPreview` versão2, com decode RGBA completo e a receita oficial reprodutível entre ARM/x64; o verificador do pacote exige sua derivação exata do master. Os prompts estão em `PROMPTS-CORRECOES-VISUAIS-20261217.json`.

## C-03 — Rio

O fundo opaco/fade foi substituído por skyline com alpha real e céu pintado independente. O fragmento de árvore cortado que entrava pela borda superior/esquerda foi removido integralmente; marcos, palmeiras, rua e calçadão permanecem reconhecíveis. A pintura tem pequenas diferenças da regeneração/registro; não é alegada identidade pixel a pixel.

O skyline gerado1998×787 foi ampliado uniformemente por1,3013013 e recortado apenas no padding transparente para a janela2600×810, fixando a base da rua em810. O céu2600×1080 tem textura completa, não um crop estreito ampliado. A câmera dinâmica e a altura física do pulo permanecem inalteradas. As fontes PNG e os parâmetros de registro constam de `production/stages/rio/source/` e do manifesto. Miniatura atualizada.

## C-04 — Djabo

As duas formas recebem limite vertical de apresentação660, compatível com o tridente. A forma política usava580; o demônio jáusava660. As curvas de seguimento, safeTop, gravidade, pulo e controles não mudam. O controle negativo apresentou topo-16,7 no salto político real; a correção mantém margem acima da área segura.

## Validação anterior à publicação

- Revisão independente da direção artística: seis desenhos por tira e comparações nos dois sentidos, composição do Rio e replays do jogo.
- Trajetória de agachar do Pai:36ticks, índices0..5 emordem, y0, semprévia, retenção final correta nosdoissentidos.
- Guardas por teclado nosdoissentidos; salto duplo real M'Dep564,82 no Rio sem a antiga faixa; salto normal político291,7 em retrato com tridente inteiro e zoom~0,95016.
-1.434testes unitários passaram, incluindo controles de alpha/apoio/progressão de crouch e limite independente do tridente. Atlas/posters continuam com alpha verdadeiro e células completas.

A validação da publicação é registrada no relatório externo do projeto após o deploy. Testes de navegador e inspeção de imagens não certificam todo hardware ou playtest humano.
