export const LESSONS = [
  { title: '1/4 · MOVIMENTO', text: 'Use o direcional para se aproximar do Obelga sem pular.', goal: 'Mova-se pelo menos 120 pontos.' },
  { title: '2/4 · DEFESA', text: 'Segure {G} para defender o golpe do Obelga.', goal: 'Defenda um golpe.' },
  { title: '3/4 · COMBO BÁSICO', text: 'Perto do Obelga, use ↓ + {L} → {M} → {H} → → + {S} para fazer quatro acertos.', goal: 'Acerte um combo de pelo menos 4 golpes.' },
  { title: '4/4 · COMBO AÉREO', text: 'Use ↓ + {H}. No acerto, segure ↑ e aperte {L} no ar.', goal: 'Acerte um golpe aéreo depois de lançar o parceiro.' },
];
export function createLesson(x) { return { index: 0, startX: x, complete: false, lifted: false, passed: [], skipped: [] }; }
export function advanceLesson(lesson, st) {
  if (!lesson || lesson.complete) return false;
  const hits = st.events.filter(e => e.t === 'hit' && e.side === 0);
  const wasLifted = lesson.lifted;
  if (st.f[0].y <= 0 && hits.some(e => e.launch)) lesson.lifted = true;
  const done = [
    Math.abs(st.f[0].x - lesson.startX) >= 120,
    st.events.some(e => ['block', 'perfect'].includes(e.t) && e.side === 0),
    hits.some(e => e.combo >= 4),
    wasLifted && st.f[0].y > 0 && hits.some(e => e.launch),
  ][lesson.index];
  if (!done) return false;
  lesson.passed.push(lesson.index++); lesson.lifted = false;
  lesson.complete = lesson.index >= LESSONS.length;
  return true;
}
export function skipLesson(lesson) {
  if (!lesson || lesson.complete) return;
  lesson.skipped.push(lesson.index++); lesson.lifted = false;
  lesson.complete = lesson.index >= LESSONS.length;
}

export const TOUCH_LESSON_KEYS = { G: 'DEF', X: 'SUPER', L: 'LEVE', M: 'MÉDIO', H: 'FORTE', S: 'ESP' };

export function lessonPrompt(lesson, keys) {
  const text = LESSONS[lesson?.index]?.text;
  if (!text) return `Etapas cumpridas: ${lesson?.passed.length || 0}/${LESSONS.length}. Continue praticando ou volte ao menu.`;
  return text.replace(/\{([A-Z])\}/g, (_, key) => keys[key] || TOUCH_LESSON_KEYS[key]);
}
