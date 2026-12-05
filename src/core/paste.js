// Tarjetas a partir de un texto pegado: apuntes, una lista que te pasaron o dos columnas de una
// hoja de cálculo. Funciones puras: leen el texto y dicen qué tarjetas salen y qué líneas no se
// entendieron, sin guardar nada.
import {
  hasGap
} from './rich.js';

export const LIMITS = {
  topic: 80,
  section: 80,
  question: 1000,
  answer: 4000,
  text: 200000
};

// Un tema para las tarjetas que siguen: «# Bases de datos» o «Tema: Bases de datos».
const HEADING = /^(?:#\s+|tema\s*:\s*)(.+)$/i;
// Una sección dentro del tema: «## Claves» o «Sección: Claves». Un tema nuevo la cierra.
const SECTION = /^(?:#{2,6}\s+|secci[oó]n\s*:\s*)(.+)$/i;
// Pregunta y respuesta con etiqueta: «P: …» y «R: …» (también Q:/A:, Pregunta:/Respuesta:).
const QUESTION_LABEL = /^(?:p|q|pregunta|question)\s*:\s*/i;
const ANSWER_LABEL = /^(?:r|a|respuesta|answer)\s*:\s*/i;
// Viñetas y numeración de una lista: «- », «* », «• », «1. », «2) ».
const BULLET = /^(?:[-*•]|\d{1,3}[.)])\s+/;
// Lo que separa pregunta y respuesta en una sola línea. El tabulador es el de una hoja de cálculo.
const SEPARATORS = ['\t', ' | ', ' :: '];

// Quita la negrita de una etiqueta («**P:** …» es «P: …») y, en una pregunta, la viñeta de la
// lista, como en las listas de Markdown.
const unbold = text => text.replace(/^(\*\*|__)([^*_]{1,12}?:)\1\s*/, '$2 ').trim();
const clean = text => unbold(text.replace(BULLET, ''));
// Se busca con un espacio a cada lado para reconocer también «| respuesta» al principio.
const separatorOf = line => SEPARATORS.find(separator => ` ${line} `.includes(separator)) ?? null;

// Lee el texto y devuelve { cards, problems }. Cada tarjeta lleva la línea donde empieza; las
// tarjetas sin tema se quedan con topic '' para que quien llama pida uno.
export function cardsFromText(text, {
  topic = ''
} = {}) {
  const cards = [];
  const problems = [];
  let current = clip(topic, LIMITS.topic),
    section = '';
  const lines = String(text ?? '').slice(0, LIMITS.text).replace(/\r\n?/g, '\n').split('\n');

  const add = (line, fields) => {
    const card = {
      line,
      topic: fields.topic ?? current,
      question: fields.question.trim(),
      answer: fields.answer.trim()
    };
    // La sección es del tema escrito arriba: una fila que trae su propio tema no la hereda.
    if (section && card.topic === current) card.section = section;
    if (!card.question) return problems.push({
      line,
      reason: 'Falta la pregunta.'
    });
    if (card.question.length > LIMITS.question) return problems.push({
      line,
      reason: `La pregunta pasa de ${LIMITS.question} caracteres.`
    });
    if (card.answer.length > LIMITS.answer) return problems.push({
      line,
      reason: `La respuesta pasa de ${LIMITS.answer} caracteres.`
    });
    if (hasGap(card.question)) card.type = 'cloze';
    else if (!card.answer) return problems.push({
      line,
      reason: 'Falta la respuesta: escríbela debajo o sepárala con «|».'
    });
    cards.push(card);
  };

  // Bloques: líneas seguidas, separadas por líneas en blanco o por un tema nuevo.
  let block = [];
  const flush = () => {
    if (block.length) readBlock(block);
    block = [];
  };
  lines.forEach((raw, index) => {
    const line = raw.trimEnd();
    const heading = line.trim().match(HEADING);
    const part = line.trim().match(SECTION);
    if (heading) {
      flush();
      current = clip(heading[1], LIMITS.topic);
      section = '';
    } else if (part) {
      flush();
      section = clip(part[1], LIMITS.section);
    } else if (!line.trim()) flush();
    else block.push({
      line: index + 1,
      text: line.trim()
    });
  });
  flush();
  return {
    cards,
    problems
  };

  // Cómo se lee un bloque: con etiquetas si empieza por «P:», una tarjeta por línea si alguna
  // línea separa pregunta y respuesta y, si no, como un bloque suelto.
  function readBlock(entries) {
    const first = entries[0].text;
    if (QUESTION_LABEL.test(clean(first))) readLabelled(entries);
    else if (entries.length === 1 || entries.some(entry => separatorOf(entry.text))) readLines(entries);
    else add(entries[0].line, {
      // Un bloque suelto: la primera línea es la pregunta y el resto, la respuesta.
      question: clean(first),
      answer: [unbold(entries[1].text).replace(ANSWER_LABEL, ''), ...entries.slice(2).map(entry => entry.text)].join(
        '\n')
    });
  }

  // Una tarjeta por línea. Una línea sin separador continúa la respuesta anterior, salvo que
  // tenga un hueco {{…}}: entonces es una tarjeta de rellenar.
  function readLines(entries) {
    let last = null;
    const close = () => {
      if (last) add(last.line, last);
      last = null;
    };
    for (const entry of entries) {
      const separator = separatorOf(entry.text);
      if (separator) {
        close();
        const parts = ` ${entry.text} `.split(separator).map(part => part.trim());
        // Tres columnas de una hoja de cálculo: tema, pregunta y respuesta.
        const withTopic = separator === '\t' && parts.length >= 3;
        last = {
          line: entry.line,
          ...(withTopic ? {
            topic: clip(parts[0], LIMITS.topic) || current
          } : {}),
          question: clean(withTopic ? parts[1] : parts[0]),
          answer: (withTopic ? parts.slice(2) : parts.slice(1)).filter(Boolean).join(separator === '\t' ? ' ' :
            separator)
        };
      } else if (hasGap(entry.text) || !last) {
        close();
        last = {
          line: entry.line,
          question: clean(entry.text),
          answer: ''
        };
      } else last.answer += `\n${entry.text}`;
    }
    close();
  }

  // P: y R: marcan dónde empieza cada parte; varias parejas pueden ir seguidas. Una línea con su
  // propio separador o con un hueco {{…}} es otra tarjeta, como en una lista.
  function readLabelled(entries) {
    let card = null,
      field = 'question';
    for (const entry of entries) {
      const text = clean(entry.text);
      if (!QUESTION_LABEL.test(text) && (separatorOf(entry.text) || hasGap(entry.text) || !card)) {
        if (card) add(card.line, card);
        card = null;
        readLines([entry]);
      } else if (QUESTION_LABEL.test(text)) {
        if (card) add(card.line, card);
        card = {
          line: entry.line,
          question: text.replace(QUESTION_LABEL, ''),
          answer: ''
        };
        field = 'question';
      } else if (ANSWER_LABEL.test(text)) {
        card.answer = text.replace(ANSWER_LABEL, '');
        field = 'answer';
      } else card[field] += field === 'answer' ? `\n${entry.text}` : ` ${text}`;
    }
    if (card) add(card.line, card);
  }
}

function clip(text, max) {
  return String(text ?? '').trim().slice(0, max);
}

const simple = text => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ')
  .trim();

// Las tarjetas pegadas que ya tienes (mismo tema y misma pregunta) o que se repiten en el propio
// texto. Devuelve sus posiciones en la lista.
export function findDuplicates(cards, existing) {
  const seen = new Set(existing.map(card => `${simple(card.topic)}\n${simple(card.question)}`));
  const repeated = new Set();
  cards.forEach((card, index) => {
    const key = `${simple(card.topic)}\n${simple(card.question)}`;
    if (seen.has(key)) repeated.add(index);
    seen.add(key);
  });
  return repeated;
}
