import test from 'node:test';
import assert from 'node:assert/strict';
import {
  texToMathML
} from '../src/core/math.js';
import {
  parseRich,
  hasGap,
  renderRich,
  plainText
} from '../src/core/rich.js';

const inner = tex => texToMathML(tex).replace(/^<math>|<\/math>$/g, '');

test('Letras, números y operadores llevan su etiqueta', () => {
  assert.equal(inner('x+1'), '<mrow><mi>x</mi><mo>+</mo><mn>1</mn></mrow>');
  assert.equal(inner('a-b'), '<mrow><mi>a</mi><mo>−</mo><mi>b</mi></mrow>');
  assert.equal(inner('0,5'), '<mn>0,5</mn>');
  assert.equal(inner('42.000'), '<mn>42.000</mn>');
  assert.equal(texToMathML('x', true), '<math display="block"><mi>x</mi></math>');
});

test('Índices, fracciones y raíces', () => {
  assert.equal(inner('x^2'), '<msup><mi>x</mi><mn>2</mn></msup>');
  assert.equal(inner('x_j^{(i)}'),
    '<msubsup><mi>x</mi><mi>j</mi><mrow><mo stretchy="false">(</mo><mi>i</mi><mo stretchy="false">)</mo></mrow></msubsup>'
    );
  assert.equal(inner('\\frac{1}{2m}'), '<mfrac><mn>1</mn><mrow><mn>2</mn><mi>m</mi></mrow></mfrac>');
  assert.equal(inner('\\sqrt{x}'), '<msqrt><mi>x</mi></msqrt>');
  assert.equal(inner('\\sqrt[3]{x}'), '<mroot><mi>x</mi><mn>3</mn></mroot>');
  assert.equal(inner("f'"), '<msup><mi>f</mi><mo>′</mo></msup>');
});

test('Símbolos, acentos y estilos de letra', () => {
  assert.equal(inner('\\alpha'), '<mi>α</mi>');
  assert.equal(inner('\\partial J'), '<mrow><mi>∂</mi><mi>J</mi></mrow>');
  assert.equal(inner('a\\cdot b'), '<mrow><mi>a</mi><mo>⋅</mo><mi>b</mi></mrow>');
  assert.equal(inner('\\hat{y}'), '<mover accent="true"><mi>y</mi><mo>^</mo></mover>');
  assert.equal(inner('\\mathbf{w}'), '<mi>𝐰</mi>');
  assert.equal(inner('\\mathbb{R}'), '<mi>ℝ</mi>');
  assert.equal(inner('\\log x'), '<mrow><mi mathvariant="normal">log</mi><mi>x</mi></mrow>');
  assert.equal(inner('\\text{si } x'), '<mrow><mtext>si </mtext><mi>x</mi></mrow>');
});

test('Los sumatorios llevan sus límites encima y debajo', () => {
  assert.equal(inner('\\sum_{i=1}^{m}'),
    '<munderover><mo movablelimits="true">∑</mo><mrow><mi>i</mi><mo>=</mo><mn>1</mn></mrow><mi>m</mi></munderover>');
  assert.equal(inner('\\lim_{x\\to 0}'),
    '<munder><mo movablelimits="true">lim</mo><mrow><mi>x</mi><mo>→</mo><mn>0</mn></mrow></munder>');
  assert.equal(inner('\\int_0^1'), '<msubsup><mo>∫</mo><mn>0</mn><mn>1</mn></msubsup>');
});

test('Los paréntesis con \\left y \\right se estiran', () => {
  assert.equal(inner('\\left(\\frac{a}{b}\\right)'),
    '<mrow><mo fence="true" stretchy="true">(</mo><mfrac><mi>a</mi><mi>b</mi></mfrac><mo fence="true" stretchy="true">)</mo></mrow>'
    );
});

test('La notación del curso se convierte entera', () => {
  const out = texToMathML('f_{\\mathbf{w},b}(\\mathbf{x}^{(i)}) = \\mathbf{w}\\cdot\\mathbf{x}^{(i)} + b');
  assert.ok(out.startsWith('<math><mrow><msub><mi>f</mi><mrow><mi>𝐰</mi><mo>,</mo><mi>b</mi></mrow></msub>'));
  assert.equal(out.includes('merror'), false);
  assert.equal(texToMathML('J(w,b) = \\frac{1}{2m}\\sum_{i=1}^{m}(\\hat{y}^{(i)} - y^{(i)})^2').includes('merror'),
    false);
});

test('Lo que no se entiende se marca sin romper el resto', () => {
  assert.equal(inner('\\desconocido x'), '<mrow><merror><mtext>\\desconocido</mtext></merror><mi>x</mi></mrow>');
  assert.equal(inner('a}b'), '<mrow><mi>a</mi><merror><mtext>}</mtext></merror><mi>b</mi></mrow>');
  assert.ok(texToMathML('{'.repeat(500) + 'x').includes('demasiado anidada'));
  assert.equal(texToMathML(''), '<math></math>');
});

test('Nada de lo escrito puede colarse como HTML', () => {
  const out = texToMathML('\\text{<img src=x onerror=alert(1)>} < "a" & b');
  assert.equal(/<img|<script/i.test(out), false);
  assert.ok(out.includes('&lt;img'));
  assert.ok(out.includes('&lt;') && out.includes('&amp;') && out.includes('&quot;'));
  const rich = renderRich('<b>hola</b> $x<1$');
  assert.ok(rich.startsWith('&lt;b&gt;hola&lt;/b&gt; <math>'));
});

test('Las fórmulas se reconocen entre $ y $$, y un $ suelto es solo texto', () => {
  assert.deepEqual(parseRich('Coste $J(w)$ mínimo').map(segment => segment.type), ['text', 'math', 'text']);
  assert.equal(parseRich('$$x^2$$')[0].display, true);
  assert.equal(parseRich('$x$')[0].display, false);
  for (const literal of ['42.000 · 2 + 45.000 = 129.000 $.', 'Baja de 70.156 $ a 61.823 $, porque…',
      'Cuesta 5$ y 10$', 'Un $ suelto', 'Precio: \\$20'
    ]) {
    assert.deepEqual(parseRich(literal).map(segment => segment.type), ['text'], literal);
  }
  assert.equal(parseRich('Precio: \\$20')[0].value, 'Precio: $20');
  assert.equal(renderRich('línea 1\nlínea 2'), 'línea 1<br>línea 2');
});

test('Los huecos solo existen en las tarjetas de rellenar y pueden llevar fórmulas', () => {
  const sentence = 'La tasa de aprendizaje {{$\\alpha$}} controla el tamaño del {{paso}}.';
  assert.equal(hasGap(sentence), true);
  assert.equal(hasGap('Sin huecos'), false);
  assert.equal(hasGap('Solo {{abierto'), false);
  assert.equal(renderRich(sentence, {
    gaps: 'hide'
  }), 'La tasa de aprendizaje <span class="cloze-gap" role="img" aria-label="hueco">[…]</span> controla el tamaño del <span class="cloze-gap" role="img" aria-label="hueco">[…]</span>.');
  const shown = renderRich(sentence, {
    gaps: 'show'
  });
  assert.ok(shown.includes('<mark class="cloze-fill"><math><mi>α</mi></math></mark>'));
  assert.ok(shown.includes('<mark class="cloze-fill">paso</mark>'));
  assert.equal(renderRich('{{literal}}'), '{{literal}}');
  // Unas llaves dobles dentro de una fórmula no abren un hueco.
  assert.equal(hasGap('$\\frac{1}{{2m}}$'), false);
  assert.equal(hasGap('{{$\\frac{a}{b}$}}'), true);
});

test('El texto plano sirve para listas y búsquedas', () => {
  assert.equal(plainText('La tasa {{$\\alpha$}} controla\nel paso', {
    gaps: true
  }), 'La tasa [\\alpha] controla el paso');
  assert.equal(plainText('Coste $J$'), 'Coste J');
});
