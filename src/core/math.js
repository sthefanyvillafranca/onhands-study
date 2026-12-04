// Fórmulas: convierte un subconjunto de TeX en MathML, que los navegadores dibujan sin
// bibliotecas. Solo se generan etiquetas conocidas y todo el texto sale escapado.

export const escapeXML = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[char]);

const MAX_DEPTH = 40;

const GREEK = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ϵ',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  vartheta: 'ϑ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'ϕ',
  varphi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Xi: 'Ξ',
  Pi: 'Π',
  Sigma: 'Σ',
  Upsilon: 'Υ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω'
};
// Símbolos que se leen como identificadores (mi).
const IDENTIFIERS = {
  ...GREEK,
  partial: '∂',
  nabla: '∇',
  infty: '∞',
  ell: 'ℓ',
  emptyset: '∅'
};
const OPERATORS = {
  cdot: '⋅',
  times: '×',
  div: '÷',
  pm: '±',
  mp: '∓',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  ne: '≠',
  neq: '≠',
  approx: '≈',
  sim: '∼',
  propto: '∝',
  equiv: '≡',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  iff: '⇔',
  mapsto: '↦',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  cup: '∪',
  cap: '∩',
  forall: '∀',
  exists: '∃',
  neg: '¬',
  land: '∧',
  lor: '∨',
  ldots: '…',
  cdots: '⋯',
  dots: '…',
  circ: '∘',
  ast: '∗',
  star: '⋆',
  mid: '∣',
  vert: '|',
  Vert: '‖',
  langle: '⟨',
  rangle: '⟩',
  lfloor: '⌊',
  rfloor: '⌋',
  lceil: '⌈',
  rceil: '⌉'
};
// Operadores grandes: con límites encima y debajo en modo bloque, a un lado en línea.
const LARGE = {
  sum: '∑',
  prod: '∏'
};
const INTEGRALS = {
  int: '∫',
  iint: '∬',
  oint: '∮'
};
const LIMIT_WORDS = new Set(['lim', 'max', 'min', 'sup', 'inf', 'argmax', 'argmin']);
const FUNCTIONS = new Set(['log', 'ln', 'exp', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'arcsin', 'arccos',
  'arctan', 'sinh', 'cosh', 'tanh', 'det', 'dim', 'ker', 'deg', 'gcd', 'Pr', 'sgn', 'arg', 'softmax', 'ReLU'
]);
const ACCENTS = {
  hat: '^',
  widehat: '^',
  bar: '‾',
  overline: '‾',
  vec: '→',
  tilde: '~',
  widetilde: '~',
  dot: '˙',
  ddot: '¨'
};
const SPACES = {
  ',': '0.1667em',
  ':': '0.2222em',
  '>': '0.2222em',
  ';': '0.2778em',
  ' ': '0.25em',
  quad: '1em',
  qquad: '2em',
  '!': '-0.1667em'
};
const DELIMITERS = {
  '(': '(',
  ')': ')',
  '[': '[',
  ']': ']',
  '\\{': '{',
  '\\}': '}',
  '|': '|',
  '\\|': '‖',
  '\\langle': '⟨',
  '\\rangle': '⟩',
  '\\lfloor': '⌊',
  '\\rfloor': '⌋',
  '\\lceil': '⌈',
  '\\rceil': '⌉',
  '.': ''
};

// Letras matemáticas en negrita y de doble trazo, como caracteres Unicode.
function styled(text, style) {
  const DOUBLE = {
    C: 'ℂ',
    H: 'ℍ',
    N: 'ℕ',
    P: 'ℙ',
    Q: 'ℚ',
    R: 'ℝ',
    Z: 'ℤ'
  };
  return [...text].map(char => {
    const code = char.codePointAt(0);
    if (style === 'bold') {
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1D400 + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1D41A + code - 97);
      if (code >= 48 && code <= 57) return String.fromCodePoint(0x1D7CE + code - 48);
    }
    if (style === 'double') {
      if (DOUBLE[char]) return DOUBLE[char];
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1D538 + code - 65);
      if (code >= 48 && code <= 57) return String.fromCodePoint(0x1D7D8 + code - 48);
    }
    return char;
  }).join('');
}

function tokenize(tex) {
  const tokens = [];
  const pattern = /\\([a-zA-Z]+)|\\(.)|(\d+(?:[.,]\d+)*)|(\s+)|([\s\S])/gy;
  let match;
  while ((match = pattern.exec(tex))) {
    if (match[1]) tokens.push({
      type: 'command',
      value: match[1]
    });
    else if (match[2] !== undefined) tokens.push({
      type: 'symbol',
      value: match[2]
    });
    else if (match[3]) tokens.push({
      type: 'number',
      value: match[3]
    });
    else if (match[4]) tokens.push({
      type: 'space',
      value: match[4]
    });
    else tokens.push({
      type: 'char',
      value: match[5]
    });
  }
  return tokens;
}

const node = (tag, content, attributes = '') => `<${tag}${attributes}>${content}</${tag}>`;
const mi = text => node('mi', escapeXML(text), [...text].length > 1 ? ' mathvariant="normal"' : '');
const mo = (text, attributes = '') => node('mo', escapeXML(text), attributes);
const mrow = parts => parts.length === 1 ? parts[0] : node('mrow', parts.join(''));
const error = text => node('merror', node('mtext', escapeXML(text)));

class Parser {
  constructor(tex) {
    this.tokens = tokenize(tex);
    this.position = 0;
    this.depth = 0;
  }

  // Los espacios no cuentan en una fórmula, salvo dentro de 	ext{…}.
  skipSpaces() {
    while (this.tokens[this.position]?.type === 'space') this.position++;
  }

  peek() {
    this.skipSpaces();
    return this.tokens[this.position];
  }

  next() {
    this.skipSpaces();
    return this.tokens[this.position++];
  }

  // Lee una lista de átomos hasta '}' o \right (sin consumirlos) o hasta el final.
  expression() {
    const parts = [];
    for (;;) {
      const token = this.peek();
      if (!token || token.type === 'char' && token.value === '}' || token.type === 'command' && token.value === 'right')
        break;
      parts.push(this.scripted());
    }
    return parts;
  }

  // Un argumento: {grupo} o un único átomo.
  argument() {
    const token = this.peek();
    if (!token) return error('?');
    if (token.type === 'char' && token.value === '{') return mrow(this.group());
    return this.atom();
  }

  group() {
    this.next();
    if (++this.depth > MAX_DEPTH) {
      this.position = this.tokens.length;
      return [error('fórmula demasiado anidada')];
    }
    const parts = this.expression();
    this.depth--;
    if (this.peek()?.value === '}') this.next();
    return parts.length ? parts : [node('mrow', '')];
  }

  // Texto literal entre llaves, para \text{…} y \operatorname{…}.
  rawGroup() {
    if (this.peek()?.value !== '{') return '';
    this.next();
    let depth = 1,
      text = '';
    while (this.position < this.tokens.length) {
      const token = this.tokens[this.position++];
      if (token.type === 'char' && token.value === '{') depth++;
      if (token.type === 'char' && token.value === '}' && --depth === 0) break;
      text += token.type === 'command' ? `\\${token.value} ` : token.type === 'symbol' ? token.value : token.value;
    }
    return text;
  }

  // Un átomo seguido de sus índices (^, _ y primas).
  scripted() {
    const start = this.peek();
    let base = this.atom();
    const large = start?.type === 'command' && (LARGE[start.value] || LIMIT_WORDS.has(start.value));
    let sub = null,
      sup = null;
    for (;;) {
      const token = this.peek();
      if (token?.type === 'char' && token.value === "'") {
        let primes = '';
        while (this.peek()?.value === "'" && this.peek().type === 'char') {
          this.next();
          primes += '′';
        }
        sup = sup ? mrow([sup, mo(primes)]) : mo(primes);
      } else if (token?.type === 'char' && (token.value === '^' || token.value === '_')) {
        this.next();
        const script = this.argument();
        if (token.value === '^') sup = sup ? mrow([sup, script]) : script;
        else sub = sub ? mrow([sub, script]) : script;
      } else break;
    }
    if (!sub && !sup) return base;
    if (large) {
      if (sub && sup) return node('munderover', base + sub + sup);
      return node(sub ? 'munder' : 'mover', base + (sub || sup));
    }
    if (sub && sup) return node('msubsup', base + sub + sup);
    return node(sub ? 'msub' : 'msup', base + (sub || sup));
  }

  delimiter() {
    const token = this.next();
    if (!token) return '';
    const key = token.type === 'command' ? `\\${token.value}` : token.type === 'symbol' ? `\\${token.value}` : token
      .value;
    return DELIMITERS[key] ?? '';
  }

  command(name) {
    if (IDENTIFIERS[name]) return node('mi', escapeXML(IDENTIFIERS[name]));
    if (OPERATORS[name]) return mo(OPERATORS[name]);
    if (LARGE[name]) return mo(LARGE[name], ' movablelimits="true"');
    if (INTEGRALS[name]) return mo(INTEGRALS[name]);
    if (LIMIT_WORDS.has(name)) return mo(name.replace(/^arg/, 'arg '), ' movablelimits="true"');
    if (FUNCTIONS.has(name)) return mi(name);
    if (SPACES[name]) return `<mspace width="${SPACES[name]}"></mspace>`;
    if (ACCENTS[name]) return node('mover', this.argument() + mo(ACCENTS[name]), ' accent="true"');
    switch (name) {
      case 'frac':
      case 'dfrac':
      case 'tfrac':
        return node('mfrac', this.argument() + this.argument());
      case 'sqrt': {
        if (this.peek()?.value === '[') {
          this.next();
          const index = [];
          while (this.peek() && this.peek().value !== ']') index.push(this.scripted());
          this.next();
          return node('mroot', this.argument() + mrow(index.length ? index : [node('mrow', '')]));
        }
        return node('msqrt', this.argument());
      }
      case 'text':
      case 'textrm':
      case 'mbox':
        return node('mtext', escapeXML(this.rawGroup().replace(/ /g, ' ')));
      case 'operatorname':
      case 'mathrm':
        return mi(this.rawGroup().trim());
      case 'mathbf':
      case 'boldsymbol':
      case 'bm':
        return node('mi', escapeXML(styled(this.rawGroup().replace(/\s/g, ''), 'bold')));
      case 'mathbb':
        return node('mi', escapeXML(styled(this.rawGroup().replace(/\s/g, ''), 'double')));
      case 'left': {
        const open = this.delimiter();
        const inner = this.expression();
        let close = '';
        if (this.peek()?.value === 'right') {
          this.next();
          close = this.delimiter();
        }
        const fence = text => text ? mo(text, ' fence="true" stretchy="true"') : '';
        return node('mrow', fence(open) + inner.join('') + fence(close));
      }
      default:
        return error(`\\${name}`);
    }
  }

  atom() {
    const token = this.next();
    if (!token) return error('?');
    if (token.type === 'command') return this.command(token.value);
    if (token.type === 'number') return node('mn', escapeXML(token.value));
    if (token.type === 'symbol') {
      if (SPACES[token.value]) return `<mspace width="${SPACES[token.value]}"></mspace>`;
      // No hay saltos de línea dentro de una fórmula: una barra doble deja un espacio.
      if (token.value === '\\') return '<mspace width="1em"></mspace>';
      if (token.value === '{' || token.value === '}' || token.value === '|') return mo(token.value === '|' ? '‖' : token
        .value, ' stretchy="false"');
      return mo(token.value);
    }
    const char = token.value;
    if (char === '{') {
      this.position--;
      return mrow(this.group());
    }
    if (char === '}') return error('}');
    if (/\p{L}/u.test(char)) return node('mi', escapeXML(char));
    if (char === '-') return mo('−');
    if (char === '*') return mo('∗');
    if ('()[]|/'.includes(char)) return mo(char, ' stretchy="false"');
    if (char === '.') return mo('.', ' lspace="0" rspace="0"');
    if (char === '^' || char === '_') return error(char);
    if (char === '~') return '<mspace width="0.25em"></mspace>';
    return mo(char);
  }
}

// display: true dibuja la fórmula en su propia línea, centrada y a tamaño completo.
export function texToMathML(tex, display = false) {
  const parser = new Parser(String(tex));
  const parts = [];
  while (parser.peek()) {
    parts.push(...parser.expression());
    // Un '}' o \right sin pareja no debe detener el resto de la fórmula.
    const stray = parser.next();
    if (stray) parts.push(error(stray.type === 'command' ? `\\${stray.value}` : stray.value));
  }
  const body = parts.length ? mrow(parts) : '';
  return `<math${display ? ' display="block"' : ''}>${body}</math>`;
}
