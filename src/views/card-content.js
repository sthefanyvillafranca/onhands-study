import {
  escapeHTML as esc
} from '../ui.js';
import {
  renderRich,
  plainText
} from '../core/rich.js';

export const isCloze = card => card?.type === 'cloze';

function imageHTML(card, side) {
  if (!card.image || (card.imageOn ?? 'question') !== side) return '';
  return `<button type="button" class="card-image" data-zoom-image aria-label="Ampliar la imagen"><img src="${esc(card.image)}" alt="Imagen de la tarjeta"></button>`;
}

// El interior de una tarjeta: la pregunta (o la frase con huecos), su imagen y su código y,
// una vez revelada, la respuesta. Se usa al estudiar y en la vista previa del formulario.
export function cardContent(card, revealed) {
  const cloze = isCloze(card);
  const question = renderRich(card.question, {
    gaps: cloze ? (revealed ? 'show' : 'hide') : null
  });
  const answerImage = imageHTML(card, 'answer');
  const answerText = card.answer?.trim() ? `<p>${renderRich(card.answer)}</p>` : '';
  const answer = cloze ? (answerText || answerImage ?
      `<div class="answer"><span class="answer-label">NOTA</span>${answerText}${answerImage}</div>` : '') :
    `<div class="answer"><span class="answer-label">ASÍ FUNCIONA</span>${answerText}${answerImage}</div>`;
  return `
    <h2>${question}</h2>
    ${imageHTML(card, 'question')}
    ${card.code ? `<pre><code>${esc(card.code)}</code></pre>` : ''}
    ${revealed ? answer : '<div class="thinking-mark" aria-hidden="true"><i></i><i></i><i></i></div>'}`;
}

// Una línea con formato para la lista de tarjetas: fórmulas dibujadas y huecos resaltados.
export function cardLine(card) {
  const cloze = isCloze(card);
  return {
    question: renderRich(card.question, {
      gaps: cloze ? 'show' : null,
      inline: true
    }),
    answer: card.answer?.trim() ? renderRich(card.answer, {
      inline: true
    }) : cloze ? 'Rellenar el hueco' : ''
  };
}

// Una línea de texto plano para búsquedas y confirmaciones.
export function cardSummary(card) {
  return {
    question: plainText(card.question, {
      gaps: isCloze(card)
    }),
    answer: isCloze(card) ? plainText(card.answer) || 'Rellenar el hueco' : plainText(card.answer)
  };
}
