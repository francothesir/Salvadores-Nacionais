# Sprites e câmera — 17/12/2026

A defesa agachada e nove ataques de Dney voltam à arte original completa: as versões HD apresentavam pés suspensos, braço recolhido ou arma incompatível com o disparo. As fontes HD ficam preservadas; um gate por ação impede reativação acidental na reimportação.

Remove o esticamento de largura/altura de antecipação e pouso de todos os personagens. M’DEP mantém o quadro apoiado durante blockstun baixo. Rio funde o topo da pintura ao céu e sobrepõe as bordas amostradas para eliminar linhas em zoom fracionado, sem alterar a câmera ou o combate.

Validação local: 1.408 testes da suíte e 22 testes direcionados finais; build completa; 34 cenários de Chromium (20 ações/lados Dney, 12 composições do céu e dois enquadramentos extremos). Revisão artística independente de 31 pacotes/1.247 tiras em 3.741 amostras. Varredura de alpha de 10.464 quadros corporais sem quadros vazios ou contatos com a borda. Não é playtest integral de cada quadro nem certificação de hardware físico.

Ferramentas: `tools/audit-fighter-frames.mjs <raiz> <relatorio.json>` e `tools/review-sprites-camera.mjs <pasta>`. A segunda aceita `--base=... --game=/ --skip-sky` para conferir a publicação; `CHROMIUM_PATH` seleciona o navegador. `qa/sky-review.html` permite comparar a composição local, sem alterar os assets fonte.
