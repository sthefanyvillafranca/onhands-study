// Texto de las tarjetas: fórmulas entre $…$ (en línea) o $$…$$ (en su propia línea) y,
// en las tarjetas de rellenar, huecos entre {{…}}. Funciones puras; devuelven HTML seguro.
import {
  escapeXML,
  texToMathML
} from './math.js';

// ¿Es un '$' que abre una fórmula en línea? Como en Pandoc: detrás no puede haber un espacio.
const opensInline = (text, index) => text[index + 1] !== undefined && !/\s/.test(text[index + 1]);
// ¿Lo cierra? Delante no puede haber un espacio y detrás no puede seguir un número (así
// «cuesta 5 $ y 10 $» o «129.000 $.» siguen siendo texto).
const closesInline = (text, index) => !/\s/.test(text[index - 1]) && !/\d/.test(text[index + 1] ?? '');

function findClosing(text, from) {
  for (let index = from; index < text.length; index++) {
    if (text[index] === '\\') {
      index++;
      continue;
    }
    if (text[index] === '$' && closesInline(text, index)) return index;
    if (text[index] === '\n') return -1;
  }
  return -1;
}

// Divide el texto en trozos: texto, fórmula y, si se piden, huecos (que a su vez contienen
// texto y fórmulas). Un '{{' dentro de una fórmula no abre un hueco.
export function parseRich(source, {
  gaps = false
} = {}) {
  const text = String(source ?? '');
  const segments = [];
  let buffer = '';
  const flush = () => {
    if (buffer) segments.push({
      type: 'text',
      value: buffer
    });
    buffer = '';
  };
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char === '\\' && text[index + 1] === '$') {
      buffer += '$';
      index += 2;
      continue;
    }
    if (char === '$' && text[index + 1] === '$') {
      const end = text.indexOf('$$', index + 2);
      if (end > index + 2) {
        flush();
        segments.push({
          type: 'math',
          value: text.slice(index + 2, end),
          display: true
        });
        index = end + 2;
        continue;
      }
    }
    if (char === '$' && opensInline(text, index)) {
      const end = findClosing(text, index + 1);
      if (end > index + 1) {
        flush();
        segments.push({
          type: 'math',
          value: text.slice(index + 1, end),
          display: false
        });
        index = end + 1;
        continue;
      }
    }
    if (gaps && char === '{' && text[index + 1] === '{') {
      const end = closingGap(text, index + 2);
      if (end > index + 2) {
        flush();
        segments.push({
          type: 'gap',
          children: parseRich(text.slice(index + 2, end))
        });
        index = end + 2;
        continue;
      }
    }
    buffer += char;
    index++;
  }
  flush();
  return segments;
}

// El '}}' que cierra un hueco, saltando las fórmulas que contenga.
function closingGap(text, from) {
  for (let index = from; index < text.length; index++) {
    if (text[index] === '\\') {
      index++;
      continue;
    }
    if (text[index] === '$') {
      const display = text[index + 1] === '$';
      const end = display ? text.indexOf('$$', index + 2) : opensInline(text, index) ? findClosing(text, index + 1) : -1;
      if (end > index) {
        index = end + (display ? 1 : 0);
        continue;
      }
    }
    if (text[index] === '}' && text[index + 1] === '}') return index;
  }
  return -1;
}

export function hasGap(text) {
  return parseRich(text, {
    gaps: true
  }).some(segment => segment.type === 'gap');
}

// gaps: 'hide' tapa cada hueco, 'show' lo rellena resaltado y null no busca huecos.
// inline: todo en una línea (para listas): sin saltos y con las fórmulas de bloque en línea.
export function renderRich(source, {
  gaps = null,
  inline = false
} = {}) {
  const textHTML = value => inline ? escapeXML(value.replace(/\s+/g, ' ')) : escapeXML(value).replace(/\n/g, '<br>');
  const render = segments => segments.map(segment => {
    if (segment.type === 'text') return textHTML(segment.value);
    if (segment.type === 'math') return texToMathML(segment.value, segment.display && !inline);
    if (gaps === 'hide') return '<span class="cloze-gap" role="img" aria-label="hueco">[…]</span>';
    return `<mark class="cloze-fill">${render(segment.children)}</mark>`;
  }).join('');
  return render(parseRich(source, {
    gaps: Boolean(gaps)
  }));
}

// Versión de una línea para listas y búsquedas: los huecos van entre corchetes y las
// fórmulas se dejan como se escribieron.
export function plainText(source, {
  gaps = false
} = {}) {
  const flat = segments => segments.map(segment => segment.type === 'text' ? segment.value : segment.type === 'math' ?
    segment.value : `[${flat(segment.children)}]`).join('');
  return flat(parseRich(source, {
    gaps
  })).replace(/\s+/g, ' ').trim();
}
