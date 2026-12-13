# Correções gráficas dos 18 pontos

A apresentação conserva a ação atual durante o carregamento, mantém os lutadores enquadrados e posiciona os impactos no contato real. O lote inclui sete animações exclusivas de M’Dep/Belga e pega/soltura calibradas por kit. Os comandos, áudio, replay, recursos e qualidade adaptativa da versão de combate permanecem integrados.

| Item | Resultado |
| --- | --- |
| G01 | Acerto, defesa, parry e armadura usam o contato real do golpe. |
| G02 | O lançamento para trás percorre a distância até a soltura sem o salto de 195 unidades. |
| G03 | Pega, puxão e soltura usam poses próprias em 19 perfis; clinch apoiado e lados nativos preservados. |
| G04 | A câmera abre o enquadramento durante a subida do salto duplo. |
| G05 | Previews animados da própria ação avançam enquanto o atlas completo carrega. |
| G06 | Cenário e lutadores recebem a mesma sacudida; um fundo opaco evita histórico nas bordas. |
| G07 | Rótulo, cargas e texto auxiliar ocupam áreas separadas no HUD. |
| G08 | Em paisagem com toque, os recursos ficam acima dos controles. |
| G09 | Os cinco combos do Belga e suas demonstrações cabem na tela. |
| G10 | Câmera, chão e pintura de fundo cobrem os cantos e as margens do zoom. |
| L01 | M’Dep recebe Cruzado, Upper e Double Jab exclusivos. |
| L02 | Belga recebe Cross, Short Hook, golpe no corpo e gancho final exclusivos. |
| L03 | As 114 sequências de movimento HD12 integradas são preservadas, com seus dois lados. |
| M01 | A passada acompanha a distância percorrida; desacelera sob Tremor e para na parede. |
| M02 | A sombra acompanha altitude e postura; clones sem corpo não recebem sombra. |
| M03 | Luz de recorte e brilho suave por arena melhoram a leitura das silhuetas. |
| M04 | Compressão ancorada nos pés e contato de aterrissagem dão peso sem alterar recuperação. |
| M05 | A câmera segue o tempo decorrido, com equivalência a 30, 60 e 120 renders/s. |

## Arte e carregamento

As sete tiras exclusivas contêm 42 desenhos originais, seis por ação. Os PNGs de geração, prompts e hashes ficam em [source/correcao-18-20261212](../production/sprites/source/correcao-18-20261212/README.md). Os atlas anteriores permanecem intactos. O manifesto documenta a exportação dos originais de 512 px para células de 768 px, sem apresentar essa conversão como detalhe nativo adicional.

Foram gerados 1.235 previews de 128 px por célula, contendo a sequência inteira. `__first-*` passa a representar essa animação temporária. A receita v2 decodifica o master inteiro em RGBA, reduz com Lanczos3 e codifica a partir de RGBA8 explícito. Isso evita a variação ARM/x64 do atalho WebP de redução durante a leitura. Os testes cruzados confirmam igualdade de bytes e pixels sem tolerância. O cache inclui fonte, receita e versões Sharp/libvips/WebP.

O verificador do pacote distingue o poster estático legado do preview animado; verifica a derivação a partir do master original e mantém os limites de alpha e RGB da distribuição. Inventários continuam verificando quantidades e hashes dos atlas originais.

A montagem compacta em Linux no commit `518adeb` validou 3.048 referências e 1.401 derivados, com alpha intacto e erro RGB máximo de 2. O pacote de entrega ocupa 838.490.925 bytes, abaixo do limite de 900.000.000 bytes.

Os smokes de caminhada percorrem posições físicas em vez de alterar apenas o contador SF com o lutador parado. O oráculo mede a distância entre amostras e continua exigindo cada desenho e sua ordem, incluindo os dois lados nativos do Franco.

## Compatibilidade e validação

- Suíte integrada: **1.280 testes aprovados**, sem falhas ou casos ignorados. Os testes incluem input/hitstop, defesa perfeita, Libera Tudo!, chip/armadura, replay, áudio, qualidade mobile e os novos contratos gráficos.
- Sete PNGs originais e sete atlas conferidos contra o manifesto aprovado; nenhum master existente foi alterado.
- Na revisão gráfica anterior: sete arenas, oito layouts de toque, 33 combos, 56 campanhas e 237 capturas de agarrão, incluindo nove duplas com portes variados.
- Os validadores de geometria retiram backing, zoom e offset da câmera antes de comparar posições físicas. Os seis novos testes cobrem composição direta/offscreen, lado esquerdo, escala, sacudida e rejeição de deslocamento incorreto, além de pack, face, SF, pose e preview inválidos no agarrão.
- Navegador integrado: 122 ações HD, 78 áudios decodificados, 72 cenários de 5L, seis repetições/alternâncias, rotação e 28 cenas de agarrão/armadura aprovados.
- Qualidade mobile: quatro casos nas duas orientações com renderScale .6, salto duplo real e agarrão no canto; sem erro JS ou HTTP404. Em paisagem, o direcional sobreposto ainda pode cobrir as pernas no canto.
- As 56 partidas de campanha tiveram vencedores e contagens de quadros idênticos ao head anterior. Os 33 combos continuam concluindo.
- A CI do head publicado fica registrada na PR. Na bateria 5L, guarda agachada que deixa um golpe passar acima é reportada como whiff, sem ser apresentada como prova de defesa em pé.

As capturas e testes automatizados não certificam cada dupla possível, celular/controle físico, playtest humano de equilíbrio ou FPS constante.

## Reprodução

```sh
npm ci
npm test
npm run build
npm run dev -- --port=8000
```

Com o servidor ativo, as ferramentas abaixo aceitam o endereço da build e `CHROMIUM_PATH` onde disponível:

```sh
node tools/qa-18points-poses-browser.mjs http://127.0.0.1:8000/
node tools/qa-18points-grip-final.mjs http://127.0.0.1:8000/
node tools/qa-18points-grip-extremes.mjs http://127.0.0.1:8000/
QA_URL=http://127.0.0.1:8000 node tools/qa-visual-18points.mjs
```

`tools/generate-motion-previews-18points.mjs` usa cache temporário por hash. Substitui apenas os derivados de forma atômica; não trunca os masters.
