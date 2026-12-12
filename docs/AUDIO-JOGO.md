# Áudio de Salvadores Nacionais

Os 77 efeitos e o tema de menu são amostras mono a 24 kHz. A guitarra da Majis usa corda pinçada, amplificação saturada e reflexos de caixa. Tremor muda de frase com o acúmulo e tem uma resolução própria no atordoamento. A bateria do Belga segue os quatro níveis do medidor em 82, 96, 112 e 128 BPM. Em espelho, o maior nível conduz a bateria.

## Elenco

| Lutador | Sons de assinatura |
| --- | --- |
| Franco | Obturador e descarga do flash, tinta e encerramento do Compasso |
| Belga | Bumbo, caixa, chimbal, scratch e lançamento do disco |
| Majis | Riff, acorde, solo, grave, realimentação de amplificador e Tremor |
| Trunks | Mordida, sinal da Chamada, cães e chegada da ambulância |
| Ryuchi | Bainha, cortes, onda da katana e motivo do Agudo |
| M’Dep | Chute, raspagem de sola e ataques do Super |
| Chapuh | Spray, respingos de tinta e pinscher |
| Dney | Disparo, mecanismo sem bala, recarga e Olhar Laser |
| Zanata | Estalo do chicote e entrada em fúria |
| Chupetinha | Borracha, corrente e telefone em início e fim de live |
| Pavanassi | Carimbo, veto, cabine, barreira e quebra |
| Fujão | Volumes, impacto da mala atrasada e fuga |
| Pai Fujão | Bengala, proteção, chamada do capanga e tornozeleira |
| Laranjão | Barreira, veto, papeladas, finta e banimento |
| Djabo | Golpes roubados, transformação, tridente, fogo e coluna |

Os efeitos de movimento acompanham o quadro em que o golpe sai. Projéteis sinalizam o disparo e ataques atrasados sinalizam a chegada. Bloqueio, armadura, defesa perfeita, choque, agarrão, tech e contra-ataque têm respostas próprias. O jogo também sinaliza aterrissagem forte, Ginga esgotada e recuperada, nocaute, tempo esgotado e resultado. Sons de navegação e confirmação usam a mesma biblioteca.

## Mixagem e prévia

As trilhas e ambiências originais permanecem nas sete arenas. Um motivo de cordas e percussão acompanha os menus depois da primeira interação e cede lugar ao áudio da arena. Entre em **Opções → Som** para ajustar trilha, ambiência e efeitos com teclado, controle ou toque. Os três volumes são salvos neste navegador. O atalho **Som** da pausa silencia a luta inteira.

Execute `npm run dev` e abra `/tools/audio-preview.html` no servidor. O catálogo inclui exemplos isolados e atalhos de Treino. Os efeitos do jogo ficam embutidos no HTML para disparar sem uma requisição no meio da luta. Para reproduzir os WAVs a partir das fontes, execute `python3 tools/render-fighter-audio.py` e `npm run build`.

A validação de mix em hardware físico continua sendo uma etapa de escuta, especialmente no alto-falante mono de celular. A biblioteca cobre o feedback de jogo atual. Dublagem e trilha dedicada às cenas ficam para uma etapa própria.
