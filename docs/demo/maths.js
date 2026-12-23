const SIGNS = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'ο', pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  infty: '∞', hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ', emptyset: '∅', varnothing: '∅', degree: '°', angle: '∠', triangle: '△', square: '□', partial: '∂', nabla: '∇', prime: '′', ldots: '…', dots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱',
};
const OPERATORS = {
  times: '×', div: '÷', pm: '±', mp: '∓', cdot: '⋅', ast: '∗', star: '⋆', circ: '∘', bullet: '∙', oplus: '⊕', otimes: '⊗', wedge: '∧', land: '∧', vee: '∨', lor: '∨', neg: '¬', lnot: '¬', cup: '∪', cap: '∩', setminus: '∖',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝', ll: '≪', gg: '≫', in: '∈', notin: '∉', ni: '∋', subset: '⊂', supset: '⊃', subseteq: '⊆', supseteq: '⊇', forall: '∀', exists: '∃', perp: '⊥', parallel: '∥', mid: '∣', therefore: '∴', because: '∵',
  to: '→', rightarrow: '→', gets: '←', leftarrow: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', iff: '⟺', implies: '⟹', mapsto: '↦', uparrow: '↑', downarrow: '↓', longrightarrow: '⟶', rightleftharpoons: '⇌',
  langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', lbrace: '{', rbrace: '}', vert: '|', Vert: '‖', backslash: '\\', colon: ':',
};
const LARGE = { sum: '∑', prod: '∏', coprod: '∐', bigcup: '⋃', bigcap: '⋂', int: '∫', iint: '∬', iiint: '∭', oint: '∮' };
const NAMES = ['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'sinh', 'cosh', 'tanh', 'arcsin', 'arccos', 'arctan', 'log', 'ln', 'lg', 'exp', 'det', 'dim', 'ker', 'gcd', 'deg', 'arg', 'mod'];
const UNDER = ['lim', 'max', 'min', 'sup', 'inf', 'limsup', 'liminf', 'argmax', 'argmin'];
const SPACES = { ',': '.17em', ':': '.22em', ';': '.28em', '!': '-.17em', ' ': '.3em', quad: '1em', qquad: '2em', enspace: '.5em', thinspace: '.17em' };
const ACCENTS = { hat: '^', widehat: '^', bar: '¯', overline: '¯', vec: '→', overrightarrow: '→', dot: '˙', ddot: '¨', tilde: '~', widetilde: '~', check: 'ˇ', overbrace: '⏞' };
const FONTS = { mathbf: 'bold', boldsymbol: 'bold', bm: 'bold', mathbb: 'double', mathcal: 'script', mathscr: 'script', mathfrak: 'fraktur', mathrm: 'plain', mathit: 'italic', mathsf: 'plain', mathtt: 'plain', operatorname: 'plain' };
const FENCES = { matrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], cases: ['{', ''], aligned: ['', ''], align: ['', ''], 'align*': ['', ''], split: ['', ''], gathered: ['', ''], array: ['', ''], smallmatrix: ['', ''] };
const DOUBLE = { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' }, SCRIPT = { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' }, FRAKTUR = { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' };
const STARTS = { bold: [0x1d400, 0x1d41a, 0x1d7ce], double: [0x1d538, 0x1d552, 0x1d7d8], script: [0x1d49c, 0x1d4b6], fraktur: [0x1d504, 0x1d51e] };

function letter(c, font) {
  const [upper, lower, digit] = STARTS[font] ?? [], odd = { double: DOUBLE, script: SCRIPT, fraktur: FRAKTUR }[font]?.[c];
  if (odd) return odd;
  if (upper && /[A-Z]/.test(c)) return String.fromCodePoint(upper + c.charCodeAt(0) - 65);
  if (lower && /[a-z]/.test(c)) return String.fromCodePoint(lower + c.charCodeAt(0) - 97);
  if (digit && /\d/.test(c)) return String.fromCodePoint(digit + Number(c));
  return c;
}

const node = (tag, inside, more = {}) => ({ tag, inside, more });
const group = list => list.length === 1 ? list[0] : node('mrow', list);
const sign = (text, more) => node('mo', text, more);

export function parse(tex) {
  const bits = tex.match(/\\(?:[a-zA-Z]+\*?|[\s\S])|\d+(?:[.,]\d+)*|\s+|[\s\S]/g) ?? [];
  let at = 0;
  const peek = () => bits[at], gap = () => { while (/^\s+$/.test(bits[at] ?? '')) at++; };
  const raw = () => { gap(); if (peek() !== '{') return bits[at++] ?? ''; let out = '', deep = 0; do { const bit = bits[at++]; if (bit === '{') { if (deep++) out += bit; } else if (bit === '}') { if (--deep) out += bit; } else out += bit; } while (deep && at < bits.length); return out; };
  const some = stop => { const list = []; for (gap(); at < bits.length && !stop(peek()); gap()) { const made = scripts(); if (made) list.push(made); } return list; };
  const argument = font => { gap(); if (peek() !== '{') return one(font) ?? node('mrow', []); at++; const list = some(bit => bit === '}'); at++; return group(font ? list.map(part => restyle(part, font)) : list); };
  const short = () => { gap(); if (/^\d.+$/.test(peek() ?? '')) bits.splice(at, 1, ...peek()); return argument(); };
  const restyle = (part, font) => Array.isArray(part.inside) ? { ...part, inside: part.inside.map(inner => restyle(inner, font)) } : ['mi', 'mn'].includes(part.tag) ? node('mi', [...part.inside].map(c => letter(c, font)).join(''), font === 'plain' ? { mathvariant: 'normal' } : {}) : part;

  function scripts() {
    const base = one();
    if (!base) return;
    let low, high;
    for (gap(); ['_', '^', "'"].includes(peek()); gap()) {
      const bit = bits[at++];
      if (bit === '_') low = argument();
      else if (bit === '^') high = high ? group([high, argument()]) : argument();
      else { let marks = '′'; while (peek() === "'") { marks += '′'; at++; } high = high ? group([high, sign(marks)]) : sign(marks); }
    }
    if (!low && !high) return base;
    const around = base.more?.around;
    if (low && high) return node(around ? 'munderover' : 'msubsup', [base, low, high]);
    return low ? node(around ? 'munder' : 'msub', [base, low]) : node(around ? 'mover' : 'msup', [base, high]);
  }

  function rows(end) {
    const list = [[[]]];
    for (gap(); at < bits.length; gap()) {
      if (peek() === '\\end') { at++; raw(); break; }
      if (peek() === '&') { at++; list.at(-1).push([]); continue; }
      if (peek() === '\\\\') { at++; gap(); if (peek() === '[') while (at < bits.length && bits[at++] !== ']'); list.push([[]]); continue; }
      if (peek() === '\\hline') { at++; continue; }
      const made = scripts();
      if (made) list.at(-1).at(-1).push(made);
    }
    if (list.length > 1 && list.at(-1).every(cell => !cell.length)) list.pop();
    const align = end === 'cases' ? 'left' : /^(?:align|aligned|split)/.test(end) ? 'sides' : 'center';
    return node('mtable', list.map(row => node('mtr', row.map((cell, n) => node('mtd', [group(cell)], { style: `text-align:${align === 'sides' ? n % 2 ? 'left' : 'right' : align}${align === 'sides' ? `;padding-inline:${n % 2 ? '.2em .8em' : '0'}` : ''}` })))));
  }

  function one() {
    gap();
    const bit = bits[at++];
    if (bit === undefined) return;
    if (bit === '{') { at--; return argument(); }
    if (bit === '}') return;
    if (/^\d/.test(bit)) return node('mn', bit);
    if (/^\p{L}$/u.test(bit)) return node('mi', bit);
    if (!bit.startsWith('\\')) return sign({ '-': '−', '*': '∗', "'": '′' }[bit] ?? bit, '()[]|'.includes(bit) ? { stretchy: 'false' } : {});
    const name = bit.slice(1);
    if (SIGNS[name]) return node('mi', SIGNS[name], /^[A-Z]/.test(name) || /dots|infty|degree|prime|emptyset/.test(name) ? { mathvariant: 'normal' } : {});
    if (OPERATORS[name]) return sign(OPERATORS[name]);
    if (LARGE[name]) return sign(LARGE[name], { largeop: 'true', around: !name.includes('int') });
    if (NAMES.includes(name)) return node('mrow', [node('mi', name), node('mspace', '', { width: '.12em' })]);
    if (UNDER.includes(name)) return sign(name.replace(/^(lim|arg)(?=.)/, '$1 '), { around: true, lspace: '.1em', rspace: '.17em' });
    if (SPACES[name]) return node('mspace', '', { width: SPACES[name] });
    if (/^[dtc]?frac$/.test(name)) return node('mfrac', [short(), short()]);
    if (/^[dt]?binom$/.test(name)) return group([sign('('), node('mfrac', [argument(), argument()], { linethickness: '0' }), sign(')')]);
    if (name === 'sqrt') { gap(); if (peek() !== '[') return node('msqrt', [argument()]); at++; const root = group(some(next => next === ']')); at++; return node('mroot', [argument(), root]); }
    if (name === 'underline' || name === 'underbrace') { const inside = argument(); return node('munder', [inside, sign(name === 'underline' ? '_' : '⏟')], { around: true }); }
    if (ACCENTS[name]) return node('mover', [argument(), sign(ACCENTS[name], { stretchy: String(/over|wide/.test(name)) })], { accent: 'true', around: name === 'overbrace' });
    if (FONTS[name]) return FONTS[name] === 'plain' ? node('mi', raw(), { mathvariant: 'normal' }) : argument(FONTS[name]);
    if (['text', 'textrm', 'textbf', 'textit', 'mbox'].includes(name)) return node('mtext', raw().replaceAll(' ', '\u00a0'));
    if (['displaystyle', 'textstyle', 'limits', 'nolimits', 'nonumber', 'notag'].includes(name)) return node('mrow', []);
    if (/^(?:big|Big|bigg|Bigg)[lrm]?$/.test(name)) { const inside = one(); return inside && sign(inside.inside, { minsize: { big: '1.2em', Big: '1.6em', bigg: '2em', Bigg: '2.6em' }[name.replace(/[lrm]$/, '')] }); }
    if (name === 'left') {
      const fence = () => { gap(); const next = bits[at++] ?? '.'; return next === '.' ? '' : OPERATORS[next.slice(1)] ?? { '\\{': '{', '\\}': '}', '\\|': '‖' }[next] ?? next; };
      const open = fence(), list = [];
      for (gap(); at < bits.length && peek() !== '\\right'; gap()) { if (peek() === '\\middle') { at++; list.push(sign(fence(), { stretchy: 'true' })); continue; } const made = scripts(); if (made) list.push(made); }
      at++;
      const close = fence();
      return group([sign(open, { stretchy: 'true', form: 'prefix' }), ...list, sign(close, { stretchy: 'true', form: 'postfix' })]);
    }
    if (name === 'begin') {
      const kind = raw();
      if (kind === 'array') { gap(); if (peek() === '{') raw(); }
      const [open, close] = FENCES[kind] ?? ['', ''], inside = rows(kind);
      return open || close ? group([sign(open, { stretchy: 'true', form: 'prefix' }), inside, sign(close, { stretchy: 'true', form: 'postfix' })]) : inside;
    }
    if (name === 'end' || name === 'right') { if (name === 'end') raw(); return; }
    if (/^[^a-zA-Z]$/.test(name)) return name === '\\' ? node('mspace', '', { linebreak: 'newline' }) : sign(name === '|' ? '‖' : name);
    return node('mtext', bit, { class: 'odd' });
  }

  const list = [];
  while (at < bits.length) { const made = scripts(); if (made) list.push(made); }
  return node('mrow', list);
}

const SPACE = 'http://www.w3.org/1998/Math/MathML';
export function drawMaths(tex, wide) {
  const build = ({ tag, inside, more }) => {
    const element = document.createElementNS(SPACE, tag);
    for (const [name, value] of Object.entries(more)) if (name !== 'around') element.setAttribute(name, value);
    if (more.around) element.setAttribute('movablelimits', 'false');
    if (Array.isArray(inside)) element.append(...inside.map(build));
    else element.textContent = inside;
    return element;
  };
  const root = document.createElementNS(SPACE, 'math');
  if (wide) root.setAttribute('display', 'block');
  root.setAttribute('aria-label', tex);
  root.append(build(parse(tex)));
  return root;
}
