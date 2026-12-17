# Seis problemas corrigidos e validados — 17/12/2026

Correções baseadas no PR54 `10aafe4cff3250d97c7e9ba1a09db460b487bd44`, na branch `codex/seis-problemas-20261217`. Sem merge ou deploy nesta entrega.

## Entregue

- **SN-01/SN-02:** mantidas e revalidadas as soluções de storage do PR54. A inicialização tolera getter negado; falha de escrita mantém progresso na aba, checkpoints e preferências, com aviso visível.
- **SN-03:** pausa por desconexão do PR54 preservada; reconectar não reaproveita o aperto de chegada para retomar automaticamente.
- **SN-04:** timeout usa a vida restante das duas barras do Djabo; o golpe que causa transformação no último quadro não inverte a vitória. Dica distingue KO e vitória por tempo.
- **SN-05:** uma mensagem compartilhada no canvas e menu nativo anuncia turnê completa e final liberado na galeria, para os oito heróis.
- **SN-06:** troca de identidade no mesmo índice registra perda, descarta entradas antigas e exige confirmação. Botões já pressionados não confirmam o controle novo. Eventos cobrem desconexão entre pollings; perdas durante VS sobrevivem até o primeiro tick da luta.

Detalhes: [docs/SEIS-PROBLEMAS-20261217.md](docs/SEIS-PROBLEMAS-20261217.md). Nenhuma arte, hitbox, dano, IA ou áudio foi alterado. O desempate por tempo do Djabo é a mudança de regra intencional.

## Validação concluída

- **1.393/1.393 testes unitários aprovados**, zero falhas, cancelamentos ou casos pulados; 50,85 s, Node v26.13.1. [Log](artifacts/seis-problemas/unit.log).
- **18/18 testes focados aprovados**, incluindo as sete regressões de prontidão do PR54 e onze casos novos. São parte da suíte completa, não testes adicionais independentes.
- **168/168 confrontos simulados concluídos** (8 heróis × 7 chefes × 3 dificuldades), sem estados numéricos inválidos. Um seed por encontro; não é avaliação humana de balanceamento. [JSON](artifacts/seis-problemas/campanha-tres-dificuldades.json).
- **33/33 combos aprovados**. [Log](artifacts/seis-problemas/combos.log).
- **Build completa com arte original gerada e reproduzida** pelo script oficial, cerca de 3.305 KB de HTML com assets externos. Duas gerações deram o mesmo SHA256: `10d263967e449786ed7e7d177c020d36e8b565f76dcb71703b2ae9ce017bf27e`.
- **Chromium 159.0.8154.59:** os seis achados passaram em perfis isolados; armazenamento negado/quota, timeout, oito finais em menu nativo e layouts retrato/paisagem/desktop, desconexão e substituição. Sem erros de página. [Resultados](artifacts/seis-problemas/browser/result.json).
- **Smoke geral aprovado:** campanha inicia na Zanata, seletor completo, áudio por arena, ferramentas touch, luta nas duas orientações e opções persistidas. [Log](artifacts/seis-problemas/smoke-geral.log).
- **Revisão independente aprovada para lógica**, 35 testes focados e verificação do diff. Seu primeiro achado adicional — perda durante VS — foi corrigido e retestado antes do aceite.
- `git diff --check` limpo e `git diff --quiet -- production` aprovado: os assets versionados permanecem idênticos à base.

As capturas do menu final em retrato e desktop foram inspecionadas visualmente: mensagem completa e legível. Elas usam fixtures diagnósticas; não representam uma campanha concluída manualmente nesta sessão. A conferência automatizada de paisagem e os testes gerais também passaram. Não foi certificada a sensação dos controles, hardware físico, áudio por escuta ou balanceamento humano.

## Ambiente e evidências

O Dropbox descarregava arquivos do checkout para placeholders, inclusive índice Git e dependências, bloqueando as primeiras tentativas de suíte/build. A validação final foi executada em `/private/tmp/sn-runtime-exato-20261217`, com assets exatos do PR54 e `npm ci` local. As 2.506 fontes foram conferidas por SHA de blob Git, sem divergências; nenhum manifest foi inventado. As tentativas anteriores no Dropbox não são usadas para alegar aprovação.

O patch, a build, as fontes alteradas e as evidências finais ficam também em `implementacoes/correcao-seis-problemas-20261217` no workspace. Para repetir: `npm test`, `npm run build`, `node tools/smoke-six-findings.mjs` e `CHROMIUM_PATH=... node tools/smoke-browser.mjs`.

Os links de evidências neste documento apontam para arquivos locais da entrega. O workflow mobile passa a executar o novo smoke e publicar suas capturas/JSON como artifact de CI nas próximas execuções.

Controles e celulares físicos, escuta crítica e playtest humano permanecem fora do escopo validado. A versão pública só muda após integração e publicação do PR.
