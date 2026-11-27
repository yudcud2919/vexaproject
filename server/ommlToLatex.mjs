/**
 * Pure OOXML OMML (<m:oMath> / <m:oMathPara>) -> LaTeX converter.
 * Works directly on fast-xml-parser nodes parsed with { preserveOrder: true, ignoreAttributes: false }.
 */

const SYMBOL_MAP = {
  '∞': '\\infty ',
  '≤': '\\le ',
  '≥': '\\ge ',
  '≠': '\\ne ',
  '≈': '\\approx ',
  '±': '\\pm ',
  '∓': '\\mp ',
  '×': '\\times ',
  '·': '\\cdot ',
  '÷': '\\div ',
  '∈': '\\in ',
  '∉': '\\notin ',
  '⊂': '\\subset ',
  '⊆': '\\subseteq ',
  '⊃': '\\supset ',
  '∪': '\\cup ',
  '∩': '\\cap ',
  '∅': '\\emptyset ',
  '∀': '\\forall ',
  '∃': '\\exists ',
  '→': '\\to ',
  '←': '\\leftarrow ',
  '⇒': '\\Rightarrow ',
  '⇔': '\\Leftrightarrow ',
  'ℝ': '\\mathbb{R}',
  'ℤ': '\\mathbb{Z}',
  'ℕ': '\\mathbb{N}',
  'ℚ': '\\mathbb{Q}',
  'ℂ': '\\mathbb{C}',
  'π': '\\pi ',
  'α': '\\alpha ',
  'β': '\\beta ',
  'γ': '\\gamma ',
  'δ': '\\delta ',
  'Δ': '\\Delta ',
  'ε': '\\varepsilon ',
  'θ': '\\theta ',
  'λ': '\\lambda ',
  'μ': '\\mu ',
  'σ': '\\sigma ',
  'φ': '\\varphi ',
  'ω': '\\omega ',
  'Ω': '\\Omega ',
  '∫': '\\int ',
  '∑': '\\sum ',
  '∏': '\\prod ',
  '√': '\\sqrt',
  '°': '^\\circ ',
  '⊥': '\\perp ',
  '∥': '\\parallel ',
  '∠': '\\angle ',
  '−': '-',
  '–': '-',
};

const NARY_MAP = {
  '∫': '\\int',
  '∬': '\\iint',
  '∭': '\\iiint',
  '∮': '\\oint',
  '∑': '\\sum',
  '∏': '\\prod',
  '⋃': '\\bigcup',
  '⋂': '\\bigcap',
  '⋁': '\\bigvee',
  '⋀': '\\bigwedge',
};

const KNOWN_FUNCS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh',
  'log', 'ln', 'lg', 'exp', 'lim', 'max', 'min', 'sup', 'inf', 'det', 'gcd',
]);

function getTagName(node) {
  if (!node || typeof node !== 'object') return null;
  for (const key of Object.keys(node)) {
    if (key !== ':@' && key !== '#text') return key;
  }
  return null;
}

function getChildren(node, tag) {
  const name = tag || getTagName(node);
  if (!name) return [];
  const val = node[name];
  return Array.isArray(val) ? val : [];
}

function findChild(children, tagName) {
  return children.find((c) => getTagName(c) === tagName) || null;
}

function findAllChildren(children, tagName) {
  return children.filter((c) => getTagName(c) === tagName);
}

function getAttr(node, attrName) {
  return node?.[':@']?.[`@_${attrName}`];
}

function getValAttr(parentChildren, propTagName) {
  const child = findChild(parentChildren, propTagName);
  if (!child) return undefined;
  return getAttr(child, 'm:val') ?? getAttr(child, 'w:val') ?? getAttr(child, 'val');
}

function extractRawText(nodes) {
  let out = '';
  for (const node of nodes) {
    if (node['#text'] !== undefined) {
      out += String(node['#text']);
    } else {
      const tag = getTagName(node);
      if (tag) {
        out += extractRawText(getChildren(node, tag));
      }
    }
  }
  return out;
}

function escapeAndMapMathText(text) {
  let result = '';
  for (const ch of text) {
    if (SYMBOL_MAP[ch]) {
      result += SYMBOL_MAP[ch];
    } else if (ch === '{' || ch === '}') {
      result += '\\' + ch;
    } else {
      result += ch;
    }
  }
  return result;
}

function convertNodes(nodes) {
  if (!Array.isArray(nodes)) return '';
  let out = '';
  for (const node of nodes) {
    out += convertNode(node);
  }
  return out;
}

function convertNode(node) {
  if (!node || typeof node !== 'object') return '';
  if (node['#text'] !== undefined) {
    return escapeAndMapMathText(String(node['#text']));
  }

  const tag = getTagName(node);
  if (!tag) return '';
  const children = getChildren(node, tag);

  switch (tag) {
    case 'm:oMathPara':
    case 'm:oMath':
    case 'm:e':
    case 'm:num':
    case 'm:den':
    case 'm:deg':
    case 'm:sub':
    case 'm:sup':
    case 'm:lim':
    case 'm:fName':
    case 'm:r':
      return convertNodes(children);

    case 'm:t':
    case 'w:t': {
      const raw = extractRawText(children);
      return escapeAndMapMathText(raw);
    }

    // Fraction: \frac{num}{den}
    case 'm:f': {
      const fPr = findChild(children, 'm:fPr');
      const fType = fPr ? getValAttr(getChildren(fPr, 'm:fPr'), 'm:type') : undefined;
      const numNode = findChild(children, 'm:num');
      const denNode = findChild(children, 'm:den');
      const num = numNode ? convertNode(numNode).trim() : '';
      const den = denNode ? convertNode(denNode).trim() : '';
      if (fType === 'noBar') {
        return `\\binom{${num}}{${den}}`;
      }
      if (fType === 'lin') {
        return `{${num}}/{${den}}`;
      }
      return `\\frac{${num}}{${den}}`;
    }

    // Radical: \sqrt[deg]{e}
    case 'm:rad': {
      const degNode = findChild(children, 'm:deg');
      const eNode = findChild(children, 'm:e');
      const deg = degNode ? convertNode(degNode).trim() : '';
      const body = eNode ? convertNode(eNode).trim() : '';
      if (deg) {
        return `\\sqrt[${deg}]{${body}}`;
      }
      return `\\sqrt{${body}}`;
    }

    // Superscript: {e}^{sup}
    case 'm:sSup': {
      const eNode = findChild(children, 'm:e');
      const supNode = findChild(children, 'm:sup');
      const base = eNode ? convertNode(eNode).trim() : '';
      const sup = supNode ? convertNode(supNode).trim() : '';
      return `${base}^{${sup}}`;
    }

    // Subscript: {e}_{sub}
    case 'm:sSub': {
      const eNode = findChild(children, 'm:e');
      const subNode = findChild(children, 'm:sub');
      const base = eNode ? convertNode(eNode).trim() : '';
      const sub = subNode ? convertNode(subNode).trim() : '';
      return `${base}_{${sub}}`;
    }

    // Sub + Superscript: {e}_{sub}^{sup}
    case 'm:sSubSup': {
      const eNode = findChild(children, 'm:e');
      const subNode = findChild(children, 'm:sub');
      const supNode = findChild(children, 'm:sup');
      const base = eNode ? convertNode(eNode).trim() : '';
      const sub = subNode ? convertNode(subNode).trim() : '';
      const sup = supNode ? convertNode(supNode).trim() : '';
      return `${base}_{${sub}}^{${sup}}`;
    }

    // Pre-sub/superscript
    case 'm:sPre': {
      const eNode = findChild(children, 'm:e');
      const subNode = findChild(children, 'm:sub');
      const supNode = findChild(children, 'm:sup');
      const base = eNode ? convertNode(eNode).trim() : '';
      const sub = subNode ? convertNode(subNode).trim() : '';
      const sup = supNode ? convertNode(supNode).trim() : '';
      return `{}_{${sub}}^{${sup}}${base}`;
    }

    // N-ary operator (integral, sum, product...)
    case 'm:nary': {
      const naryPr = findChild(children, 'm:naryPr');
      const chr = naryPr ? getValAttr(getChildren(naryPr, 'm:naryPr'), 'm:chr') : '∫';
      const op = NARY_MAP[chr || '∫'] || '\\int';
      const subNode = findChild(children, 'm:sub');
      const supNode = findChild(children, 'm:sup');
      const eNode = findChild(children, 'm:e');
      const sub = subNode ? convertNode(subNode).trim() : '';
      const sup = supNode ? convertNode(supNode).trim() : '';
      const body = eNode ? convertNode(eNode).trim() : '';
      let res = op;
      if (sub) res += `_{${sub}}`;
      if (sup) res += `^{${sup}}`;
      return `${res} ${body}`;
    }

    // Delimiters: (), [], {}, | |, systems of equations
    case 'm:d': {
      const dPr = findChild(children, 'm:dPr');
      const dPrChildren = dPr ? getChildren(dPr, 'm:dPr') : [];
      const begChr = getValAttr(dPrChildren, 'm:begChr') ?? '(';
      const endChr = getValAttr(dPrChildren, 'm:endChr') ?? ')';
      const sepChr = getValAttr(dPrChildren, 'm:sepChr') ?? '|';
      const eNodes = findAllChildren(children, 'm:e');

      // Detect piecewise / system of equations: { with eqArr or matrix and no closing brace
      if (begChr === '{' && (endChr === '' || endChr === ' ')) {
        const inner = eNodes.map((e) => convertNode(e).trim()).join(' \\\\ ');
        if (inner.includes('\\begin{aligned}') || inner.includes('\\begin{matrix}')) {
          return `\\left\\{ ${inner} \\right.`;
        }
        return `\\begin{cases} ${inner} \\end{cases}`;
      }

      const mapDelim = (ch, fallback) => {
        if (ch === '' || ch === ' ') return '.';
        if (ch === '{') return '\\{';
        if (ch === '}') return '\\}';
        return ch || fallback;
      };

      const left = mapDelim(begChr, '(');
      const right = mapDelim(endChr, ')');
      const body = eNodes.map((e) => convertNode(e).trim()).join(` ${sepChr} `);
      return `\\left${left} ${body} \\right${right}`;
    }

    // Function application (sin, cos, lim, log...)
    case 'm:func': {
      const fNameNode = findChild(children, 'm:fName');
      const eNode = findChild(children, 'm:e');
      const rawName = fNameNode ? convertNode(fNameNode).trim() : '';
      const body = eNode ? convertNode(eNode).trim() : '';
      const funcLatex = KNOWN_FUNCS.has(rawName) ? `\\${rawName}` : rawName;
      return `${funcLatex} ${body}`;
    }

    // Lower / Upper limit (e.g., \lim_{x \to 0})
    case 'm:limLow': {
      const eNode = findChild(children, 'm:e');
      const limNode = findChild(children, 'm:lim');
      const base = eNode ? convertNode(eNode).trim() : '';
      const lim = limNode ? convertNode(limNode).trim() : '';
      const baseLatex = KNOWN_FUNCS.has(base) ? `\\${base}` : base;
      return `${baseLatex}_{${lim}}`;
    }

    case 'm:limUpp': {
      const eNode = findChild(children, 'm:e');
      const limNode = findChild(children, 'm:lim');
      const base = eNode ? convertNode(eNode).trim() : '';
      const lim = limNode ? convertNode(limNode).trim() : '';
      return `\\overset{${lim}}{${base}}`;
    }

    // Accents (\vec, \bar, \hat, \widehat)
    case 'm:acc': {
      const accPr = findChild(children, 'm:accPr');
      const chr = accPr ? getValAttr(getChildren(accPr, 'm:accPr'), 'm:chr') : '';
      const eNode = findChild(children, 'm:e');
      const body = eNode ? convertNode(eNode).trim() : '';
      if (chr === '\u20D7' || chr === '→') return `\\vec{${body}}`;
      if (chr === '\u0302' || chr === '^') return body.length > 1 ? `\\widehat{${body}}` : `\\hat{${body}}`;
      if (chr === '\u0304' || chr === '¯') return `\\overline{${body}}`;
      return `\\vec{${body}}`;
    }

    // Bar (overline / underline)
    case 'm:bar': {
      const barPr = findChild(children, 'm:barPr');
      const pos = barPr ? getValAttr(getChildren(barPr, 'm:barPr'), 'm:pos') : 'top';
      const eNode = findChild(children, 'm:e');
      const body = eNode ? convertNode(eNode).trim() : '';
      return pos === 'bot' ? `\\underline{${body}}` : `\\overline{${body}}`;
    }

    // Matrix
    case 'm:m': {
      const rows = findAllChildren(children, 'm:mr');
      const rowStrings = rows.map((mr) => {
        const cells = findAllChildren(getChildren(mr, 'm:mr'), 'm:e');
        return cells.map((cell) => convertNode(cell).trim()).join(' & ');
      });
      return `\\begin{matrix} ${rowStrings.join(' \\\\ ')} \\end{matrix}`;
    }

    // Equation array
    case 'm:eqArr': {
      const eNodes = findAllChildren(children, 'm:e');
      const lines = eNodes.map((e) => convertNode(e).trim());
      return `\\begin{aligned} ${lines.join(' \\\\ ')} \\end{aligned}`;
    }

    // Ignore pure property nodes
    case 'm:rPr':
    case 'm:ctrlPr':
    case 'm:fPr':
    case 'm:radPr':
    case 'm:naryPr':
    case 'm:dPr':
    case 'm:accPr':
    case 'm:barPr':
    case 'm:mPr':
    case 'm:eqArrPr':
    case 'm:oMathParaPr':
    case 'w:rPr':
      return '';

    default:
      return convertNodes(children);
  }
}

/**
 * Convert an OMML node (<m:oMath> or <m:oMathPara>) into a cleaned LaTeX string.
 */
export function ommlNodeToLatex(node) {
  const raw = convertNode(node);
  return raw
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/(\()\s+/g, '$1')
    .trim();
}
