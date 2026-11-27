import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { runExamFsmFromBlocks } from './docxParser.mjs';

const PAGE_FOOTER_HEADER_RE =
  /(?:trang\s*\d+\s*\/\s*\d+|page\s*\d+\s*(?:of|\/)\s*\d+|hướng\s*dẫn\s*chấm.*trang\s*\d+|xem\s*thêm\s*:.*https?:\/\/|^https?:\/\/\S+$|^[-–—=\s]*hết[-–—=\s]*$|^[-–—]?\s*\d+\s*[-–—]?$)/i;

// Symbol / MT Extra Private Use Area (U+F000 - U+F0FF) -> real Unicode math symbols
const PUA_SYMBOL_MAP = {
  '\uF020': ' ',
  '\uF028': '(',
  '\uF029': ')',
  '\uF02B': '+',
  '\uF02C': ',',
  '\uF02D': '-',
  '\uF02E': '.',
  '\uF02F': '/',
  '\uF03A': ':',
  '\uF03B': ';',
  '\uF03C': '<',
  '\uF03D': '=',
  '\uF03E': '>',
  '\uF044': 'Δ',
  '\uF052': 'ℝ',
  '\uF05B': '[',
  '\uF05D': ']',
  '\uF061': 'α',
  '\uF062': 'β',
  '\uF067': 'γ',
  '\uF064': 'δ',
  '\uF065': 'ε',
  '\uF06C': 'λ',
  '\uF06D': 'μ',
  '\uF070': 'π',
  '\uF073': 'σ',
  '\uF066': 'φ',
  '\uF077': 'ω',
  '\uF057': 'Ω',
  '\uF07B': '{',
  '\uF07C': '|',
  '\uF07D': '}',
  '\uF0A1': 'ℝ',
  '\uF0A2': "'",
  '\uF0A3': '≤',
  '\uF0A4': '/',
  '\uF0A5': '∞',
  '\uF0AE': '→',
  '\uF0AC': '←',
  '\uF0B0': '°',
  '\uF0B1': '±',
  '\uF0B2': "''",
  '\uF0B3': '≥',
  '\uF0B4': '×',
  '\uF0B7': '·',
  '\uF0B8': '÷',
  '\uF0B9': '≠',
  '\uF0BB': '≈',
  '\uF0BC': '…',
  '\uF0C6': '∅',
  '\uF0C7': '∩',
  '\uF0C8': '∪',
  '\uF0C9': '⊃',
  '\uF0CA': '⊇',
  '\uF0CC': '⊂',
  '\uF0CD': '⊆',
  '\uF0CE': '∈',
  '\uF0CF': '∉',
  '\uF0D0': '∠',
  '\uF0D6': '√',
  '\uF0D7': '·',
  '\uF0DB': '⇔',
  '\uF0DE': '⇒',
  '\uF0E5': '∑',
  '\uF0F2': '∫',
};

const VECTOR_ARROW_PUA_RE = /^[\uF072\uF075\uF0E6-\uF0FE\s]+$/;

function isVectorArrowItem(str) {
  return Boolean(str) && VECTOR_ARROW_PUA_RE.test(str) && /[\uF072\uF075]/.test(str);
}

function decodeMathTypePua(str) {
  if (!str) return '';
  let out = '';
  for (const ch of str) {
    if (PUA_SYMBOL_MAP[ch] !== undefined) {
      out += PUA_SYMBOL_MAP[ch];
    } else {
      const code = ch.charCodeAt(0);
      // Drop remaining unmapped Private Use Area glyphs (tofu boxes!) and control chars
      if ((code >= 0xe000 && code <= 0xf8ff) || (code < 0x20 && code !== 0x09 && code !== 0x0a)) {
        continue;
      }
      out += ch;
    }
  }
  return out;
}

function isRedRgb(r, g, b) {
  // Handle both 0..1 floats and 0..255 ints
  const scale = r <= 1 && g <= 1 && b <= 1 ? 255 : 1;
  const R = r * scale;
  const G = g * scale;
  const B = b * scale;
  return R >= 150 && R - G >= 60 && R - B >= 60;
}

function rgbToHex(r, g, b) {
  const scale = r <= 1 && g <= 1 && b <= 1 ? 255 : 1;
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n * scale)));
  return [clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
}

function parsePdfColorArgs(args) {
  if (!Array.isArray(args) || args.length === 0) return { isRed: false, color: null };
  // pdfjs-dist v4/v5 passes a single CSS hex string like "#d90d0d"
  if (typeof args[0] === 'string') {
    const clean = args[0].replace(/^#/, '').trim().toLowerCase();
    if (/^[0-9a-f]{6}$/.test(clean)) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return {
        isRed: isRedRgb(r, g, b),
        color: clean === '000000' || clean === 'ffffff' ? null : clean,
      };
    }
    return { isRed: false, color: null };
  }
  if (args.length >= 3) {
    const [r, g, b] = args;
    const hex = rgbToHex(r, g, b);
    return {
      isRed: isRedRgb(r, g, b),
      color: hex === '000000' || hex === 'ffffff' ? null : hex,
    };
  }
  return { isRed: false, color: null };
}

/**
 * Inspect PDF page operator list to collect:
 *  - horizontal underline segments [{ x1, x2, y }]
 *  - red-colored text boxes or sequence of text-op colors
 */
async function extractPageStyleHints(page) {
  const underlines = [];
  const textOpColors = [];

  try {
    const opList = await page.getOperatorList();
    const OPS = pdfjsLib.OPS;
    let curColor = null;
    let curIsRed = false;
    // Track simple CTM translation/scale for underline paths
    const ctmStack = [[1, 0, 0, 1, 0, 0]];
    let ctm = [1, 0, 0, 1, 0, 0];

    const multiplyMat = (m1, m2) => [
      m1[0] * m2[0] + m1[2] * m2[1],
      m1[1] * m2[0] + m1[3] * m2[1],
      m1[0] * m2[2] + m1[2] * m2[3],
      m1[1] * m2[2] + m1[3] * m2[3],
      m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
      m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
    ];

    const transformPt = (x, y) => [
      ctm[0] * x + ctm[2] * y + ctm[4],
      ctm[1] * x + ctm[3] * y + ctm[5],
    ];

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];

      if (fn === OPS.save) {
        ctmStack.push([...ctm]);
      } else if (fn === OPS.restore) {
        if (ctmStack.length > 1) ctm = ctmStack.pop();
      } else if (fn === OPS.transform && Array.isArray(args) && args.length === 6) {
        ctm = multiplyMat(ctm, args);
      } else if (fn === OPS.setFillRGBColor) {
        const parsed = parsePdfColorArgs(args);
        curIsRed = parsed.isRed;
        curColor = parsed.color;
      } else if (fn === OPS.setFillGray) {
        curIsRed = false;
        curColor = null;
      } else if (fn === OPS.setFillCMYKColor && Array.isArray(args) && args.length >= 4) {
        const [c, m, y, k] = args;
        const r = (1 - c) * (1 - k);
        const g = (1 - m) * (1 - k);
        const b = (1 - y) * (1 - k);
        const hex = rgbToHex(r, g, b);
        curIsRed = isRedRgb(r, g, b);
        curColor = hex === '000000' || hex === 'ffffff' ? null : hex;
      } else if (fn === OPS.showText || fn === OPS.showSpacedText) {
        textOpColors.push({ isRed: curIsRed, color: curColor });
      } else if (fn === OPS.constructPath && Array.isArray(args) && args.length >= 2) {
        const pathOps = args[0];
        const coords = args[1];
        if (!Array.isArray(pathOps) || !Array.isArray(coords)) continue;
        let ci = 0;
        let lastX = 0;
        let lastY = 0;
        for (const pop of pathOps) {
          if (pop === OPS.moveTo) {
            const [tx, ty] = transformPt(coords[ci], coords[ci + 1]);
            lastX = tx;
            lastY = ty;
            ci += 2;
          } else if (pop === OPS.lineTo) {
            const [tx, ty] = transformPt(coords[ci], coords[ci + 1]);
            ci += 2;
            const dx = Math.abs(tx - lastX);
            const dy = Math.abs(ty - lastY);
            // Short horizontal stroke -> underline candidate
            if (dy <= 1.5 && dx >= 4 && dx <= 90) {
              underlines.push({
                x1: Math.min(lastX, tx),
                x2: Math.max(lastX, tx),
                y: (lastY + ty) / 2,
              });
            }
            lastX = tx;
            lastY = ty;
          } else if (pop === OPS.rectangle) {
            const [rx, ry] = transformPt(coords[ci], coords[ci + 1]);
            const [rx2, ry2] = transformPt(coords[ci] + coords[ci + 2], coords[ci + 1] + coords[ci + 3]);
            ci += 4;
            const w = Math.abs(rx2 - rx);
            const h = Math.abs(ry2 - ry);
            // Thin horizontal rectangle -> Word/PDF underline!
            if (h <= 2.5 && w >= 4 && w <= 90) {
              underlines.push({
                x1: Math.min(rx, rx2),
                x2: Math.max(rx, rx2),
                y: (ry + ry2) / 2,
              });
            }
          } else if (pop === OPS.curveTo) {
            ci += 6;
          } else if (pop === OPS.curveTo2 || pop === OPS.curveTo3) {
            ci += 4;
          }
        }
      }
    }
  } catch {
    // Non-fatal: continue with plain text extraction if operatorList fails
  }

  return { underlines, textOpColors };
}

function hasUnderlineNear(x, y, width, underlines) {
  const xStart = x - 2;
  const xEnd = x + Math.max(width, 6) + 2;
  for (const u of underlines) {
    // PDF y-axis increases upward: underline sits ~1..5pt below text baseline y
    const dy = y - u.y;
    if (dy >= -2 && dy <= 6) {
      const overlap = Math.min(xEnd, u.x2) - Math.max(xStart, u.x1);
      if (overlap >= 3) return true;
    }
  }
  return false;
}

/**
 * Group PDF text items into reading-order ParagraphBlocks with preserved column gaps
 * and underline/red-color answer-key hints.
 */
function buildBlocksFromPageItems(items, pageHeight, styleHints) {
  const { underlines, textOpColors } = styleHints;
  const positioned = [];
  const vectorArrows = [];
  let textOpIdx = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || typeof item.str !== 'string') continue;
    const rawStr = item.str;
    if (!rawStr.trim()) continue;

    const colorHint = textOpColors[textOpIdx] || { isRed: false, color: null };
    textOpIdx += 1;

    const tx = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
    const x = Number(tx[4] || 0);
    const y = Number(tx[5] || 0);
    const fontSize = Math.max(6, Math.hypot(tx[0] || 0, tx[1] || 0) || Math.abs(item.height || 11));
    const width = Number(item.width || rawStr.length * fontSize * 0.5);

    // Capture MathType MT Extra vector-arrow glyphs (U+F075 / U+F072) separately so they don't render as tofu boxes
    if (isVectorArrowItem(rawStr)) {
      vectorArrows.push({ x1: x, x2: x + Math.max(width, 8), y });
      continue;
    }

    const str = decodeMathTypePua(rawStr);
    if (!str.trim()) continue;

    const fontName = String(item.fontName || '').toLowerCase();
    const isBold = fontName.includes('bold') || fontName.includes('-bd') || fontName.includes('heavy');
    const isUnderline = hasUnderlineNear(x, y, width, underlines);

    positioned.push({
      str,
      x,
      y,
      width,
      fontSize,
      isBold,
      isUnderline,
      isRed: colorHint.isRed,
      color: colorHint.color,
      hasVectorArrow: false,
    });
  }

  if (positioned.length === 0) return [];

  // Attach MathType vector arrows to the text item(s) directly underneath each arrow
  for (const arrow of vectorArrows) {
    const arrowMidX = (arrow.x1 + arrow.x2) / 2;
    let bestItem = null;
    let bestDist = Infinity;
    for (const it of positioned) {
      const dy = arrow.y - it.y;
      if (dy < 1 || dy > 16) continue;
      const overlap = Math.min(arrow.x2 + 3, it.x + it.width + 3) - Math.max(arrow.x1 - 3, it.x - 3);
      if (overlap > 0) {
        const itMidX = it.x + it.width / 2;
        const dist = Math.abs(arrowMidX - itMidX) + dy * 0.5;
        if (dist < bestDist) {
          bestDist = dist;
          bestItem = it;
        }
      }
    }
    if (bestItem && /^[A-Za-z0-9'′]+$/.test(bestItem.str.trim())) {
      bestItem.hasVectorArrow = true;
    }
  }

  // Sort top-to-bottom (higher y first in PDF coordinates), then left-to-right (lower x first)
  positioned.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 4.5) return b.y - a.y;
    return a.x - b.x;
  });

  // Group into visual lines — merge small primes (') and superscripts/subscripts into their base line!
  const lines = [];
  for (const item of positioned) {
    const isPrimeOrScript = /^['′″]+$/.test(item.str.trim()) || item.fontSize <= 8.2;
    let matchedLine = null;
    let bestDy = Infinity;

    for (let li = lines.length - 1; li >= Math.max(0, lines.length - 5); li--) {
      const ln = lines[li];
      const dy = item.y - ln.y;
      const maxUp = isPrimeOrScript ? 8.5 : Math.max(4.5, item.fontSize * 0.42);
      const maxDown = isPrimeOrScript ? 5.5 : Math.max(4.5, item.fontSize * 0.42);
      if (dy <= maxUp && dy >= -maxDown && Math.abs(dy) < bestDy) {
        bestDy = Math.abs(dy);
        matchedLine = ln;
      }
    }

    if (matchedLine) {
      matchedLine.items.push(item);
      if (!isPrimeOrScript) {
        matchedLine.baseCount += 1;
        matchedLine.y = (matchedLine.y * (matchedLine.baseCount - 1) + item.y) / matchedLine.baseCount;
      }
    } else {
      lines.push({ y: item.y, baseCount: 1, items: [item] });
    }
  }

  // Re-sort lines strictly top-to-bottom after merging scripts
  lines.sort((a, b) => b.y - a.y);

  const blocks = [];
  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);

    let fullText = '';
    const spans = [];

    for (let i = 0; i < line.items.length; i++) {
      const cur = line.items[i];
      const curIsPrime = /^['′″]+$/.test(cur.str.trim());
      if (i > 0) {
        const prev = line.items[i - 1];
        const gap = cur.x - (prev.x + prev.width);
        // Preserve wide horizontal gaps (e.g., A. ...   B. ...   C. ...   D. ...) as tab separators
        if (gap > Math.max(12, cur.fontSize * 1.15)) {
          fullText += '\t';
        } else if (
          !curIsPrime &&
          gap > Math.max(1.5, cur.fontSize * 0.16) &&
          !fullText.endsWith(' ') &&
          !cur.str.startsWith(' ')
        ) {
          fullText += ' ';
        }
      }

      const tokenText = cur.hasVectorArrow
        ? cur.str.trim().length <= 1
          ? `$\\vec{${cur.str.trim()}}$`
          : `$\\overrightarrow{${cur.str.trim()}}$`
        : cur.str;

      const start = fullText.length;
      fullText += tokenText;
      const end = fullText.length;
      spans.push({
        start,
        end,
        isBold: cur.isBold,
        isUnderline: cur.isUnderline,
        isRed: cur.isRed,
        color: cur.color,
        isHighlight: false,
      });
    }

    const trimmed = fullText.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!trimmed) continue;

    // Filter out running headers/footers ("Đề kiểm tra ... Trang 1/4 - Mã đề thi 132", "Xem thêm:", etc.)
    if (PAGE_FOOTER_HEADER_RE.test(trimmed)) {
      continue;
    }

    blocks.push({
      kind: 'paragraph',
      text: fullText,
      trimmed,
      spans,
      images: [],
      hasUnsupportedImage: false,
    });
  }

  return blocks;
}

/**
 * Main entry point: Parse a .pdf Buffer using pdfjs-dist + shared Exam FSM (zero AI API calls).
 */
export async function parsePdfExam(buffer, fileName = 'de-thi.pdf') {
  const startedAt = Date.now();
  const uint8 = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);

  const loadingTask = pdfjsLib.getDocument({
    data: uint8,
    useSystemFonts: true,
    disableFontFace: true,
    isEvalSupported: false,
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;
  const allBlocks = [];
  let totalChars = 0;

  try {
    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const [textContent, styleHints] = await Promise.all([
        page.getTextContent(),
        extractPageStyleHints(page),
      ]);
      const pageBlocks = buildBlocksFromPageItems(textContent.items || [], viewport.height, styleHints);
      for (const blk of pageBlocks) {
        totalChars += blk.trimmed.length;
        allBlocks.push(blk);
      }
      page.cleanup();
    }
  } finally {
    if (typeof pdfDoc.destroy === 'function') {
      await pdfDoc.destroy().catch(() => {});
    } else if (typeof loadingTask.destroy === 'function') {
      await loadingTask.destroy().catch(() => {});
    }
  }

  if (pageCount > 0 && totalChars < 20) {
    throw new Error(
      `File PDF này (${pageCount} trang) là PDF dạng ảnh scan (không có lớp chữ chọn được). Bộ parse thuần chỉ đọc được PDF có text gốc — bạn hãy dùng file .docx hoặc PDF xuất trực tiếp từ Word.`
    );
  }

  return runExamFsmFromBlocks(allBlocks, {
    fileName,
    images: new Map(),
    equationCount: 0,
    startedAt,
    sourceType: 'pdf',
    pageCount,
  });
}
