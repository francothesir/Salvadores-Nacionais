# Trilha e efeitos aprovados — 17/12/2026

Integração de áudio sobre main edc2af5, preservando as correções anteriores e o elenco público.

As 12 faixas fornecidas ocupam 20.892.794 bytes em AAC-LC, estéreo, 44,1 kHz, cerca de96kb/s, normalizadas para−19LUFS. On the Radar do Trunks já tem o corte dos primeiros25segundos. Os originais não são alterados; as exportações ficam em production/music com hashes e métricas no manifesto. São carregadas sob demanda por um único elemento de mídia, sem decodificar a coleção em AudioBuffer.

História: principal primeiro, secundária ao terminar, posição contínua por cenas e lutas. Versus: sorteia artista inicial e alterna adversário ao término, mantendo a rotação de cada artista. Treino usa o repertório do jogador1. A faixa da Ciça está no catálogo para a futura publicação da personagem; seu protótipo local de código/arte não faz parte desta entrega.

O ganho de combate aprovado pelo autor é **0,22**; menu tick0,055 e confirmar0,075. A trilha conserva seu nível aprovado. Ataques no vazio não tocam pancadas nem confirmação de menu; os impactos dependem dos eventos reais de contato. Defesa tem contato abafado. Há três variações por peso, nove tomadas originais curtas (105/145/195ms), limitação de sobreposição e interrupção limpa em pausa/mute. Recarga/munição vazia e estados relevantes mantêm feedback próprio discreto.

O banco original gerado e sua procedência estão em production/audio/combat-minimalista. tools/prepare-impact-bank.py reproduz a exportação; tools/render-fighter-audio.py preserva o banco ao regenerar outros efeitos.

Build inclui meta sn-build, identificador do JavaScript efetivamente carregado. A auditoria compacta inclui todas as músicas e o fluxo CI valida sua entrega/reprodução, alternância, golpes no vazio, contato e pausa via tools/smoke-published-audio.mjs. O teste pode usar --url para conferir o site HTTPS após o deploy.

Não há mudança em regras, dano, tempos de golpes, sprites ou arenas. A aprovação auditiva humana ocorreu na prévia local quiet3; publicação mantém os mesmos arquivos de música/impacto e os mesmos ganhos. Aparelho físico permanece fora da certificação automatizada.
