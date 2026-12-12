# Ataques HD de Majis, Chapuh e Dney

O manifesto ativa 152 versões de ataque com 12 quadros. Direções e variantes turbo são contadas separadamente. A coleção também contém seis idles e seis agachamentos, totalizando 164 sequências e 1.968 quadros. As 12 sequências que já estavam em produção permanecem idênticas.

| Herói | Versões de ataque HD |
| --- | ---: |
| Majis | 50 |
| Chapuh | 50 |
| Dney | 52 |

Cada faixa mantém a escala do personagem, o pivô de apoio e um mapa explícito dos quadros de animação para o tempo original do combate. No último lote, 23 faixas combinam poses inteiras previamente aprovadas da mesma direção com novas coreografias e acentos gráficos. Os novos quadros dessas faixas são composições, com as poses e os hashes registrados em `sourceInputs`. Os campos de evidência remetem ao registro de revisão. Os caminhos com prefixo `arquivo-de-arte/` identificam referências do acervo de produção.

Para reexportar o último lote em uma pasta de candidatos, execute `node tools/compose-hd12-attack-variants.mjs . /caminho/candidatos`. O comando usa o manifesto e as faixas aprovadas como fontes, sem alterar a biblioteca em uso.

O Treino mostra os dados do golpe abaixo do chão. O 5M esquerdo do Chapuh acompanha o bico da lata durante a janela ativa. O 5S turbo do Dney sinaliza somente disparos realmente emitidos, e a recarga acompanha o estado e o tempo do combate. Dano, hitboxes, recursos, duração e física foram preservados. A primeira execução de um golpe cujo HD ainda está carregando pode usar a arte anterior durante todo aquele movimento.

## Validação local

- 1.162 testes automatizados do projeto, incluindo kits antigos com suas fontes originais.
- 56 simulações de campanha concluídas e 33 combos verificados.
- 182 cenários de luta para as 23 últimas variantes com teclado e toque emulado. Após o ajuste de arte do 5M esquerdo do Chapuh, seis cenários foram repetidos na build final. O restante da build manteve os mesmos bytes, exceto os dados de bico e a referência à faixa corrigida.
- 36 verificações de continuidade de agachamento e 24 cenários adicionais para capturas.
- Seleção das sete arenas, miniaturas com carregamento de arena indisponível, retratos, primeiro combate da História, progresso persistente, Versus, opções e controles mobile.

Caminhada, corrida, salto, defesa e reações seguem nos kits anteriores. A revisão em celular físico segue pendente.
