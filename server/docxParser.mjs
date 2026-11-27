import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { ommlNodeToLatex } from './ommlToLatex.mjs';
import { convertWmfBatchToPng } from './wmfConverter.mjs';

const ORDERED_XML_PARSER = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
  parseTagValue: false,
});

const FLAT_XML_PARSER = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
});

const MIME_BY_EXT = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  wmf: 'image/x-wmf',
  emf: 'image/x-emf',
};

const NON_BLACK_IGNORED_COLORS = new Set(['', 'auto', '000000', '111111', '222222', '333333', 'ffffff']);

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

function getAttr(node, attrName) {
  return node?.[':@']?.[`@_${attrName}`];
}

function findChild(children, tagName) {
  return children.find((c) => getTagName(c) === tagName) || null;
}

function toArray(val) {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function toRoman(num) {
  const map = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let n = num;
  let out = '';
  for (const [v, sym] of map) {
    while (n >= v) {
      out += sym;
      n -= v;
    }
  }
  return out || String(num);
}

function formatNumValue(num, numFmt) {
  switch (numFmt) {
    case 'upperLetter':
      return String.fromCharCode(64 + ((num - 1) % 26) + 1);
    case 'lowerLetter':
      return String.fromCharCode(96 + ((num - 1) % 26) + 1);
    case 'upperRoman':
      return toRoman(num);
    case 'lowerRoman':
      return toRoman(num).toLowerCase();
    case 'bullet':
      return '•';
    default:
      return String(num);
  }
}

function isActualRedHex(hex) {
  const clean = String(hex || '').replace(/^#/, '').trim().toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // Genuine red / crimson / orange-red (excludes blue, dark gray, black, teal)
  return r >= 150 && r - g >= 60 && r - b >= 60;
}

/**
 * Parse word/styles.xml to inherit <w:numPr> from paragraph styles (<w:pStyle>).
 */
async function buildStyleNumberingMap(zip) {
  const map = new Map();
  const file = zip.file('word/styles.xml');
  if (!file) return map;

  const xml = await file.async('string');
  const parsed = FLAT_XML_PARSER.parse(xml);
  const styles = toArray(parsed?.['w:styles']?.['w:style']);

  const rawById = new Map();
  for (const st of styles) {
    const id = String(st['@_w:styleId'] ?? '');
    if (!id) continue;
    const basedOn = st['w:basedOn']?.['@_w:val'] ? String(st['w:basedOn']['@_w:val']) : null;
    const numPr = st['w:pPr']?.['w:numPr'];
    const numId = numPr?.['w:numId']?.['@_w:val'] ? String(numPr['w:numId']['@_w:val']) : null;
    const ilvl = numPr?.['w:ilvl']?.['@_w:val'] ? String(numPr['w:ilvl']['@_w:val']) : '0';
    rawById.set(id, { basedOn, numId, ilvl });
  }

  // Resolve basedOn inheritance
  for (const id of rawById.keys()) {
    let cur = rawById.get(id);
    const visited = new Set([id]);
    while (cur && !cur.numId && cur.basedOn && !visited.has(cur.basedOn)) {
      visited.add(cur.basedOn);
      cur = rawById.get(cur.basedOn);
    }
    if (cur?.numId && cur.numId !== '0') {
      map.set(id, { numId: cur.numId, ilvl: cur.ilvl || '0' });
    }
  }
  return map;
}

/**
 * Parse word/numbering.xml to reconstruct Word Auto-Numbering ("Câu 1.", "A.", "a)", ...).
 */
async function buildNumberingTracker(zip) {
  const file = zip.file('word/numbering.xml');
  if (!file) {
    return { getPrefix: () => '' };
  }

  const xml = await file.async('string');
  const parsed = FLAT_XML_PARSER.parse(xml);
  const numbering = parsed?.['w:numbering'];
  if (!numbering) {
    return { getPrefix: () => '' };
  }

  const abstractMap = new Map();
  for (const abs of toArray(numbering['w:abstractNum'])) {
    const absId = String(abs['@_w:abstractNumId'] ?? '');
    const levels = new Map();
    for (const lvl of toArray(abs['w:lvl'])) {
      const ilvl = String(lvl['@_w:ilvl'] ?? '0');
      const start = Number(lvl['w:start']?.['@_w:val'] ?? 1);
      const numFmt = String(lvl['w:numFmt']?.['@_w:val'] ?? 'decimal');
      const lvlText = String(lvl['w:lvlText']?.['@_w:val'] ?? '%1.');
      levels.set(ilvl, { start, numFmt, lvlText });
    }
    abstractMap.set(absId, levels);
  }

  const numToAbstract = new Map();
  const numStartOverrides = new Map();
  for (const num of toArray(numbering['w:num'])) {
    const numId = String(num['@_w:numId'] ?? '');
    const absId = String(num['w:abstractNumId']?.['@_w:val'] ?? '');
    if (numId && absId) {
      numToAbstract.set(numId, absId);
      const overrides = new Map();
      for (const ov of toArray(num['w:lvlOverride'])) {
        const ilvl = String(ov['@_w:ilvl'] ?? '0');
        const startOv = ov['w:startOverride']?.['@_w:val'];
        if (startOv !== undefined) {
          overrides.set(ilvl, Number(startOv));
        }
      }
      if (overrides.size > 0) numStartOverrides.set(numId, overrides);
    }
  }

  // Track counters per numId -> Map(ilvl -> currentNumber)
  const counters = new Map();

  return {
    getPrefix(numId, ilvl = '0') {
      const absId = numToAbstract.get(String(numId));
      if (!absId) return '';
      const levels = abstractMap.get(absId);
      if (!levels) return '';
      const lvl = levels.get(String(ilvl));
      if (!lvl || lvl.numFmt === 'bullet' || lvl.numFmt === 'none') return '';

      if (!counters.has(String(numId))) {
        counters.set(String(numId), new Map());
      }
      const numCounters = counters.get(String(numId));
      const startVal = numStartOverrides.get(String(numId))?.get(String(ilvl)) ?? lvl.start;
      const nextVal = numCounters.has(String(ilvl))
        ? numCounters.get(String(ilvl)) + 1
        : startVal;
      numCounters.set(String(ilvl), nextVal);

      // Reset deeper levels when a higher level increments
      const curIlvlInt = Number(ilvl);
      for (const key of Array.from(numCounters.keys())) {
        if (Number(key) > curIlvlInt) {
          numCounters.delete(key);
        }
      }

      const formatted = formatNumValue(nextVal, lvl.numFmt);
      const placeholder = `%${curIlvlInt + 1}`;
      const prefix = lvl.lvlText.includes(placeholder)
        ? lvl.lvlText.replace(placeholder, formatted)
        : `${formatted}.`;
      return `${prefix} `;
    },
  };
}

/**
 * Parse word/_rels/document.xml.rels to map rId -> target path in zip.
 */
async function buildRelationshipsMap(zip) {
  const file = zip.file('word/_rels/document.xml.rels');
  const map = new Map();
  if (!file) return map;

  const xml = await file.async('string');
  const parsed = FLAT_XML_PARSER.parse(xml);
  const rels = toArray(parsed?.Relationships?.Relationship);
  for (const rel of rels) {
    const id = rel['@_Id'];
    const target = rel['@_Target'];
    if (id && target) {
      map.set(String(id), String(target));
    }
  }
  return map;
}

function parseCssLengthToPx(raw) {
  if (!raw) return null;
  const m = String(raw).trim().match(/^([\d.]+)\s*(pt|px|in|cm|mm)?$/i);
  if (!m) return null;
  const val = Number(m[1]);
  const unit = (m[2] || 'pt').toLowerCase();
  if (!Number.isFinite(val) || val <= 0) return null;
  switch (unit) {
    case 'pt': return Math.round(val * 1.3333);
    case 'in': return Math.round(val * 96);
    case 'cm': return Math.round(val * 37.795);
    case 'mm': return Math.round(val * 3.7795);
    default: return Math.round(val);
  }
}

/**
 * Recursively find image relationship IDs + their real Word display dimensions
 * inside <w:drawing>, <w:pict>, or <w:object>.
 */
function findImageRefs(nodes, out = [], inherited = {}) {
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const tag = getTagName(node);
    if (!tag) continue;

    let nextInherited = inherited;

    if (tag === 'w:object') {
      nextInherited = { ...inherited, fromOleObject: true };
    } else if (tag === 'v:shape') {
      const style = String(getAttr(node, 'style') || '');
      const wMatch = style.match(/(?:^|;)\s*width\s*:\s*([^;]+)/i);
      const hMatch = style.match(/(?:^|;)\s*height\s*:\s*([^;]+)/i);
      const widthPx = wMatch ? parseCssLengthToPx(wMatch[1]) : null;
      const heightPx = hMatch ? parseCssLengthToPx(hMatch[1]) : null;
      if (widthPx || heightPx) {
        nextInherited = {
          ...inherited,
          widthPx: widthPx ?? inherited.widthPx,
          heightPx: heightPx ?? inherited.heightPx,
        };
      }
    } else if (tag === 'wp:extent') {
      const cx = Number(getAttr(node, 'cx') || 0);
      const cy = Number(getAttr(node, 'cy') || 0);
      if (cx > 0 && cy > 0) {
        nextInherited = {
          ...inherited,
          widthPx: Math.round(cx / 9525),
          heightPx: Math.round(cy / 9525),
        };
      }
    }

    if (tag === 'a:blip') {
      const embed = getAttr(node, 'r:embed') || getAttr(node, 'r:link');
      if (embed) out.push({ rId: embed, ...nextInherited });
    } else if (tag === 'v:imagedata') {
      const rid = getAttr(node, 'r:id') || getAttr(node, 'o:relid');
      if (rid) out.push({ rId: rid, ...nextInherited });
    }

    findImageRefs(getChildren(node, tag), out, nextInherited);
  }
  return out;
}

/**
 * Extract run formatting flags from <w:rPr>.
 */
function parseRunProps(rPrNode) {
  const props = {
    isBold: false,
    isUnderline: false,
    isRed: false,
    color: null,
    isHighlight: false,
    vertAlign: null, // 'superscript' | 'subscript' | null
  };
  if (!rPrNode) return props;

  const children = getChildren(rPrNode, 'w:rPr');
  for (const child of children) {
    const tag = getTagName(child);
    if (tag === 'w:b') {
      const val = getAttr(child, 'w:val');
      if (val !== '0' && val !== 'false') props.isBold = true;
    } else if (tag === 'w:u') {
      const val = getAttr(child, 'w:val');
      if (val !== 'none' && val !== '0' && val !== 'false') props.isUnderline = true;
    } else if (tag === 'w:color') {
      const val = String(getAttr(child, 'w:val') || '').toLowerCase();
      if (val && !NON_BLACK_IGNORED_COLORS.has(val)) {
        props.color = val;
        if (isActualRedHex(val)) {
          props.isRed = true;
        }
      }
    } else if (tag === 'w:highlight' || tag === 'w:shd') {
      const val = String(getAttr(child, 'w:val') || getAttr(child, 'w:fill') || '').toLowerCase();
      if (val && val !== 'none' && val !== 'auto' && val !== 'ffffff') {
        props.isHighlight = true;
      }
    } else if (tag === 'w:vertAlign') {
      const val = getAttr(child, 'w:val');
      if (val === 'superscript' || val === 'subscript') {
        props.vertAlign = val;
      }
    }
  }
  return props;
}

function extractRawTextFromOrdered(nodes) {
  let out = '';
  for (const node of nodes) {
    if (node['#text'] !== undefined) {
      out += String(node['#text']);
    } else {
      const tag = getTagName(node);
      if (tag) out += extractRawTextFromOrdered(getChildren(node, tag));
    }
  }
  return out;
}

/**
 * Extract a single <w:p> node into a rich ParagraphBlock with per-segment formatting spans.
 */
async function extractParagraphBlock(pNode, ctx) {
  const children = getChildren(pNode, 'w:p');
  const segments = [];
  const imagesInPara = [];
  let hasUnsupportedImage = false;

  // Check for auto-numbering in <w:pPr><w:numPr> OR inherited from <w:pStyle> in word/styles.xml
  const pPr = findChild(children, 'w:pPr');
  if (pPr) {
    const pPrChildren = getChildren(pPr, 'w:pPr');
    const numPr = findChild(pPrChildren, 'w:numPr');
    let numId = null;
    let ilvl = '0';
    if (numPr) {
      const numPrChildren = getChildren(numPr, 'w:numPr');
      const numIdNode = findChild(numPrChildren, 'w:numId');
      const ilvlNode = findChild(numPrChildren, 'w:ilvl');
      numId = numIdNode ? getAttr(numIdNode, 'w:val') : null;
      ilvl = ilvlNode ? getAttr(ilvlNode, 'w:val') : '0';
    } else if (ctx.styleNumMap) {
      const pStyleNode = findChild(pPrChildren, 'w:pStyle');
      const styleId = pStyleNode ? getAttr(pStyleNode, 'w:val') : null;
      if (styleId && ctx.styleNumMap.has(String(styleId))) {
        const inherited = ctx.styleNumMap.get(String(styleId));
        numId = inherited.numId;
        ilvl = inherited.ilvl;
      }
    }
    if (numId && numId !== '0') {
      const prefix = ctx.numbering.getPrefix(numId, ilvl);
      if (prefix) {
        segments.push({
          text: prefix,
          isBold: false,
          isUnderline: false,
          isRed: false,
          color: null,
          isHighlight: false,
        });
      }
    }
  }

  async function resolveImagePlaceholder(imgRef) {
    const { rId, fromOleObject = false, widthPx = null, heightPx = null } = imgRef;
    const target = ctx.rels.get(rId);
    if (!target) return null;
    const normalizedPath = target.startsWith('word/')
      ? target
      : target.startsWith('/')
        ? target.slice(1)
        : `word/${target.replace(/^\.\.\//, '')}`;
    const mediaFile = ctx.zip.file(normalizedPath);
    if (!mediaFile) return null;

    const ext = normalizedPath.split('.').pop()?.toLowerCase() || 'png';
    const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
    const isVectorLegacy = ext === 'wmf' || ext === 'emf';
    if (isVectorLegacy) {
      hasUnsupportedImage = true;
    }

    ctx.imageCounter += 1;
    const imgId = `IMG_${ctx.imageCounter}`;
    let imgObj;

    if (isVectorLegacy) {
      const rawBuf = await mediaFile.async('nodebuffer');
      ctx.pendingVectorImages.push({ id: imgId, ext, buffer: rawBuf });
      imgObj = {
        id: imgId,
        fileName: normalizedPath.split('/').pop() || `${imgId}.${ext}`,
        mime,
        unsupported: true,
        fromOleObject,
        isInlineMath: fromOleObject || (heightPx ? heightPx <= 85 : true),
        width: widthPx,
        height: heightPx,
        dataUrl: null,
      };
    } else {
      const base64 = await mediaFile.async('base64');
      imgObj = {
        id: imgId,
        fileName: normalizedPath.split('/').pop() || `${imgId}.${ext}`,
        mime,
        unsupported: false,
        fromOleObject,
        isInlineMath: fromOleObject,
        width: widthPx,
        height: heightPx,
        dataUrl: `data:${mime};base64,${base64}`,
      };
    }
    ctx.images.set(imgId, imgObj);
    imagesInPara.push(imgObj);
    return `[[${imgId}]]`;
  }

  async function walkParaNodes(nodes) {
    for (const node of nodes) {
      const tag = getTagName(node);
      if (!tag) continue;

      if (tag === 'w:r') {
        const rChildren = getChildren(node, 'w:r');
        const rPr = findChild(rChildren, 'w:rPr');
        const props = parseRunProps(rPr);

        for (const rChild of rChildren) {
          const rTag = getTagName(rChild);
          if (rTag === 'w:t') {
            let txt = extractRawTextFromOrdered(getChildren(rChild, 'w:t'));
            if (txt) {
              if (props.vertAlign === 'superscript') {
                txt = `$^{${txt}}$`;
              } else if (props.vertAlign === 'subscript') {
                txt = `$_{${txt}}$`;
              }
              segments.push({ text: txt, ...props });
            }
          } else if (rTag === 'w:tab') {
            segments.push({ text: '\t', ...props });
          } else if (rTag === 'w:br' || rTag === 'w:cr') {
            segments.push({ text: '\n', ...props });
          } else if (rTag === 'w:drawing' || rTag === 'w:pict' || rTag === 'w:object') {
            const imgRefs = findImageRefs([rChild]);
            for (const ref of imgRefs) {
              const placeholder = await resolveImagePlaceholder(ref);
              if (placeholder) {
                segments.push({ text: ` ${placeholder} `, ...props });
              }
            }
          } else if (rTag === 'mc:AlternateContent') {
            const acChildren = getChildren(rChild, 'mc:AlternateContent');
            const choice = findChild(acChildren, 'mc:Choice');
            const fallback = findChild(acChildren, 'mc:Fallback');
            let imgRefs = choice ? findImageRefs(getChildren(choice, 'mc:Choice')) : [];
            if (imgRefs.length === 0 && fallback) {
              imgRefs = findImageRefs(getChildren(fallback, 'mc:Fallback'));
            }
            for (const ref of imgRefs) {
              const placeholder = await resolveImagePlaceholder(ref);
              if (placeholder) {
                segments.push({ text: ` ${placeholder} `, ...props });
              }
            }
          }
        }
      } else if (tag === 'm:oMath') {
        const latex = ommlNodeToLatex(node);
        if (latex) {
          ctx.equationCount += 1;
          segments.push({
            text: `$${latex}$`,
            isBold: false,
            isUnderline: false,
            isRed: false,
            isHighlight: false,
          });
        }
      } else if (tag === 'm:oMathPara') {
        const latex = ommlNodeToLatex(node);
        if (latex) {
          ctx.equationCount += 1;
          segments.push({
            text: `$$${latex}$$`,
            isBold: false,
            isUnderline: false,
            isRed: false,
            isHighlight: false,
          });
        }
      } else if (tag === 'mc:AlternateContent') {
        const acChildren = getChildren(node, 'mc:AlternateContent');
        const choice = findChild(acChildren, 'mc:Choice');
        const fallback = findChild(acChildren, 'mc:Fallback');
        if (choice) {
          await walkParaNodes(getChildren(choice, 'mc:Choice'));
        } else if (fallback) {
          await walkParaNodes(getChildren(fallback, 'mc:Fallback'));
        }
      } else if (tag === 'w:hyperlink' || tag === 'w:ins' || tag === 'w:smartTag' || tag === 'w:sdt' || tag === 'w:sdtContent') {
        await walkParaNodes(getChildren(node, tag));
      }
    }
  }

  await walkParaNodes(children);

  // Build full text + character offset ranges for formatting lookup
  let fullText = '';
  const spans = [];
  for (const seg of segments) {
    const start = fullText.length;
    fullText += seg.text;
    const end = fullText.length;
    spans.push({
      start,
      end,
      isBold: seg.isBold,
      isUnderline: seg.isUnderline,
      isRed: seg.isRed,
      color: seg.color || null,
      isHighlight: seg.isHighlight,
    });
  }

  return {
    kind: 'paragraph',
    text: fullText,
    trimmed: fullText.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim(),
    spans,
    images: imagesInPara,
    hasUnsupportedImage,
  };
}

/**
 * Extract a <w:tbl> node into a structured TableBlock.
 */
async function extractTableBlock(tblNode, ctx) {
  const rows = [];
  const tblChildren = getChildren(tblNode, 'w:tbl');
  for (const child of tblChildren) {
    if (getTagName(child) !== 'w:tr') continue;
    const rowCells = [];
    for (const trChild of getChildren(child, 'w:tr')) {
      if (getTagName(trChild) !== 'w:tc') continue;
      const cellParas = [];
      for (const tcChild of getChildren(trChild, 'w:tc')) {
        if (getTagName(tcChild) === 'w:p') {
          const pBlock = await extractParagraphBlock(tcChild, ctx);
          if (pBlock.trimmed) cellParas.push(pBlock);
        }
      }
      rowCells.push({
        paragraphs: cellParas,
        text: cellParas.map((p) => p.trimmed).join(' ').trim(),
      });
    }
    if (rowCells.length > 0) {
      rows.push(rowCells);
    }
  }
  return { kind: 'table', rows };
}

/**
 * Extract detailed formatting cues in [start, end) of a ParagraphBlock.
 */
function getFormattingCuesInRange(pBlock, start, end) {
  let isUnderline = false;
  let isRed = false;
  let isHighlight = false;
  let color = null;
  for (const span of pBlock.spans) {
    if (span.end <= start || span.start >= end) continue;
    if (span.isUnderline) isUnderline = true;
    if (span.isRed) isRed = true;
    if (span.isHighlight) isHighlight = true;
    if (span.color && !color) color = span.color;
  }
  return { isUnderline, isRed, isHighlight, color };
}

function mergeCues(a, b) {
  return {
    isUnderline: a.isUnderline || b.isUnderline,
    isRed: a.isRed || b.isRed,
    isHighlight: a.isHighlight || b.isHighlight,
    color: a.color || b.color || null,
  };
}

// ---------- Regex patterns for Vietnamese THPT Exam FSM ----------

const PART_3_RE =
  /^(?:PHẦN|Phần|PHAN|Phan)\s*(?:III|3|C)\b|^(?:III|3)\s*[.:)-]\s*(?:TRẮC\s*NGHIỆM\s*|TRAC\s*NGHIEM\s*)?(?:TRẢ\s*LỜI\s*NGẮN|TRA\s*LOI\s*NGAN)|^(?:TRẮC\s*NGHIỆM\s*|TRAC\s*NGHIEM\s*)?(?:TRẢ\s*LỜI\s*NGẮN|TRA\s*LOI\s*NGAN)/i;
const PART_2_RE =
  /^(?:PHẦN|Phần|PHAN|Phan)\s*(?:II|2|B)\b|^(?:II|2)\s*[.:)-]\s*(?:CÂU\s*|CAU\s*)?(?:TRẮC\s*NGHIỆM\s*|TRAC\s*NGHIEM\s*)?(?:ĐÚNG\s*[-/]?\s*SAI|DUNG\s*[-/]?\s*SAI)|^(?:CÂU\s*|CAU\s*)?(?:TRẮC\s*NGHIỆM\s*|TRAC\s*NGHIEM\s*)?(?:ĐÚNG\s*[-/]?\s*SAI|DUNG\s*[-/]?\s*SAI)/i;
const PART_1_RE =
  /^(?:PHẦN|Phần|PHAN|Phan)\s*(?:I|1|A)\b|^(?:I|1)\s*[.:)-]\s*(?:CÂU\s*|CAU\s*)?(?:TRẮC\s*NGHIỆM\s*|TRAC\s*NGHIEM\s*)?(?:NHIỀU\s*PHƯƠNG\s*ÁN|NHIEU\s*PHUONG\s*AN)|^(?:CÂU\s*|CAU\s*)?(?:TRẮC\s*NGHIỆM\s*|TRAC\s*NGHIEM\s*)?(?:NHIỀU\s*PHƯƠNG\s*ÁN|NHIEU\s*PHUONG\s*AN)/i;
const ANSWER_TABLE_HEADER_RE =
  /^(?:BẢNG\s*ĐÁP\s*ÁN|BANG\s*DAP\s*AN|HƯỚNG\s*DẪN\s*CHẤM|HUONG\s*DAN\s*CHAM|(?:ĐÁP\s*ÁN|DAP\s*AN)\s*(?:ĐỀ\s*THI|THAM\s*KHẢO|CHI\s*TIẾT)?)\s*[:.]?$/i;
const IGNORE_SECTION_HEADER_RE =
  /^(?:PHẦN|Phần|PHAN)\s*(?:IV|4|D)\b|^(?:IV|4)\s*[.:)-]\s*TỰ\s*LUẬN|^MA\s*TRẬN\s*ĐỀ|^BẢN\s*ĐẶC\s*TẢ|^HƯỚNG\s*DẪN\s*GIẢI\s*CHI\s*TIẾT/i;
const EXAM_CODE_RE = /\bMã\s*đề(?:\s*thi)?\s*[:.]?\s*(\d{2,4})\b/i;
const QUESTION_START_RE = /^(?:Câu|Cau|Bài|Bai)\s*(\d+)\s*[:.)]\s*(.*)$/i;
const EXPLANATION_START_RE = /^(?:Lời\s*giải|Loi\s*giai|Hướng\s*dẫn\s*giải|HDG|Giải)\s*[:.]?\s*(.*)$/i;
const EXPLICIT_ANSWER_RE = /^(?:Đáp\s*án|Dap\s*an|Chọn|Chon|ĐA|Trả\s*lời)\s*[:.]?\s*(.+)$/i;

function detectPartHeader(line) {
  if (QUESTION_START_RE.test(line)) return null;
  if (PART_3_RE.test(line)) return 3;
  if (PART_2_RE.test(line)) return 2;
  if (PART_1_RE.test(line)) return 1;
  // Secondary keyword match for short heading lines (e.g., "Dạng 2: Câu hỏi đúng sai")
  if (line.length <= 120) {
    if (/trả\s*lời\s*ngắn/i.test(line) && !/^chọn/i.test(line)) return 3;
    if (/đúng\s*[-/]?\s*sai/i.test(line) && !/xét\s*tính\s*đúng/i.test(line) && !/mệnh\s*đề/i.test(line)) return 2;
    if (/nhiều\s*phương\s*án\s*lựa\s*chọn/i.test(line)) return 1;
  }
  return null;
}

/**
 * Split a ParagraphBlock containing one or more MCQ options (A., B., C., D.)
 * while accurately preserving detailed formatting cues on each label!
 */
function extractMcqOptionsFromParagraph(pBlock) {
  const text = pBlock.text;
  // First check if the paragraph starts (ignoring leading whitespace) with an option A-D followed by . ) or :
  const firstMatch = text.match(/^\s*([A-D])\s*([.):])(?:\s+|$|(?=\[\[|\$))/);
  if (!firstMatch) return [];

  // Now find all option boundaries in this line:
  // Accept start-of-line, tab/newline, 2+ spaces, single space after ]]/$, OR single space before a strictly next letter (A->B->C->D)
  const regex = /(?:^|[\t\n]|\s+)([A-D])\s*([.):])(?:\s+|$|(?=\[\[|\$))/g;
  const rawMatches = [];
  let m;
  while ((m = regex.exec(text)) !== null) {
    const labelStart = m.index + m[0].indexOf(m[1]);
    const labelEnd = labelStart + m[1].length + m[2].length;
    const beforeChar = m.index > 0 ? text.slice(Math.max(0, m.index - 2), m.index) : '';
    const sep = text.slice(m.index, labelStart);
    const strongSep =
      m.index === 0 ||
      /[\t\n]/.test(sep) ||
      sep.length >= 2 ||
      beforeChar.endsWith(']]') ||
      beforeChar.endsWith('$');
    rawMatches.push({
      key: m[1],
      matchStart: m.index,
      labelStart,
      labelEnd,
      contentStart: m.index + m[0].length,
      strongSep,
    });
  }

  if (rawMatches.length === 0) return [];
  // Ensure only whitespace precedes the first option label
  if (text.slice(0, rawMatches[0].labelStart).trim().length > 0) return [];

  // Keep matches that either have a strong separator OR advance strictly alphabetically (A -> B -> C -> D)
  const matches = [rawMatches[0]];
  for (let i = 1; i < rawMatches.length; i++) {
    const prevKey = matches[matches.length - 1].key;
    const cur = rawMatches[i];
    if (cur.strongSep || cur.key.charCodeAt(0) > prevKey.charCodeAt(0)) {
      // Avoid duplicate keys in the same line unless strongSep
      if (cur.key !== prevKey) {
        matches.push(cur);
      }
    }
  }

  const options = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const next = matches[i + 1];
    const contentEnd = next ? next.matchStart : text.length;
    const rawContent = text.slice(cur.contentStart, contentEnd).replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim();
    const labelCues = getFormattingCuesInRange(pBlock, cur.labelStart, cur.labelEnd);
    const contentCues =
      rawContent.length > 0
        ? getFormattingCuesInRange(pBlock, cur.contentStart, Math.min(contentEnd, cur.contentStart + 8))
        : { isUnderline: false, isRed: false, isHighlight: false, color: null };

    options.push({
      key: cur.key,
      content: rawContent,
      cues: mergeCues(labelCues, contentCues),
    });
  }
  return options;
}

/**
 * Split a ParagraphBlock containing one or more True/False statements (a), b), c), d)).
 */
function extractTrueFalseStatementsFromParagraph(pBlock) {
  const text = pBlock.text;
  const regex = /(?:^|[\t\n]|\s{2,}|(?<=\]\]|\$)\s+)([a-d])\s*([.)])\s*/g;
  const matches = [];
  let m;
  while ((m = regex.exec(text)) !== null) {
    const labelStart = m.index + m[0].indexOf(m[1]);
    const labelEnd = labelStart + m[1].length + m[2].length;
    matches.push({
      key: m[1],
      matchStart: m.index,
      labelStart,
      labelEnd,
      contentStart: m.index + m[0].length,
    });
  }

  if (matches.length === 0 || text.slice(0, matches[0].labelStart).trim().length > 0) return [];

  const statements = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const next = matches[i + 1];
    const contentEnd = next ? next.matchStart : text.length;
    let rawContent = text.slice(cur.contentStart, contentEnd).replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim();

    let explicitAnswer = null;
    // Check explicit inline markers like (Đ), (S), [Đúng], [Sai]
    const inlineTrue = /\s*[\[(]\s*(?:Đ|Đúng|True|T)\s*[\])]\s*$/i;
    const inlineFalse = /\s*[\[(]\s*(?:S|Sai|False|F)\s*[\])]\s*$/i;
    if (inlineTrue.test(rawContent)) {
      explicitAnswer = true;
      rawContent = rawContent.replace(inlineTrue, '').trim();
    } else if (inlineFalse.test(rawContent)) {
      explicitAnswer = false;
      rawContent = rawContent.replace(inlineFalse, '').trim();
    }

    const cues = getFormattingCuesInRange(pBlock, cur.labelStart, cur.labelEnd);

    statements.push({
      key: cur.key,
      content: rawContent,
      explicitAnswer, // true | false | null
      cues,
    });
  }
  return statements;
}

const DATA_TABLE_SIGNAL_RE = /(?:-∞|\+∞|\\infty|f'\s*\(|y'|tần\s*số|nhóm|giá\s*trị|bảng\s*biến|stt)/i;

/**
 * Check if a TableBlock is an option table (e.g., 2x2, 1x4, 4x1, or | A. | eq | B. | eq |).
 */
function tryExtractOptionsFromTable(tableBlock, allowUnlabeledFourCell = false) {
  const options = [];
  const allCells = tableBlock.rows.flat();
  if (allCells.length < 2 || allCells.length > 16) return null;

  for (let i = 0; i < allCells.length; i++) {
    const cell = allCells[i];
    if (cell.paragraphs.length === 0) continue;

    // Try extracting options from any paragraph inside the cell
    let foundInCell = false;
    for (let pIdx = 0; pIdx < cell.paragraphs.length; pIdx++) {
      const extracted = extractMcqOptionsFromParagraph(cell.paragraphs[pIdx]);
      if (extracted.length > 0) {
        foundInCell = true;
        // Append remaining paragraphs in this cell to the last extracted option
        if (pIdx + 1 < cell.paragraphs.length) {
          const extra = cell.paragraphs
            .slice(pIdx + 1)
            .map((p) => p.trimmed)
            .join(' ');
          extracted[extracted.length - 1].content = `${extracted[extracted.length - 1].content} ${extra}`.trim();
        }
        // Handle split-cell layout: | A. | [MathType equation] | B. | [MathType equation] |
        const lastOpt = extracted[extracted.length - 1];
        if (!lastOpt.content && i + 1 < allCells.length) {
          const nextCell = allCells[i + 1];
          const nextStartsOpt =
            nextCell.paragraphs.length > 0 && extractMcqOptionsFromParagraph(nextCell.paragraphs[0]).length > 0;
          if (!nextStartsOpt && nextCell.text) {
            lastOpt.content = nextCell.text;
            i += 1;
          }
        }
        options.push(...extracted);
        break;
      }
    }
    void foundInCell;
  }

  const keys = new Set(options.map((o) => o.key));
  if (options.length >= 2 && (keys.has('A') || keys.has('B'))) {
    return options;
  }

  // Fallback: Unlabeled 4-cell option table (1x4, 2x2, or 4x1) where Word list/style hid A/B/C/D
  if (allowUnlabeledFourCell) {
    const nonEmptyCells = allCells.filter((c) => c.text.length > 0);
    const isOptionGrid =
      (tableBlock.rows.length === 1 && tableBlock.rows[0].length === 4) ||
      (tableBlock.rows.length === 2 && tableBlock.rows[0].length === 2 && tableBlock.rows[1].length === 2) ||
      (tableBlock.rows.length === 4 && tableBlock.rows.every((r) => r.length === 1));
    if (isOptionGrid && nonEmptyCells.length === 4) {
      const joined = nonEmptyCells.map((c) => c.text).join(' ');
      if (!DATA_TABLE_SIGNAL_RE.test(joined)) {
        const labels = ['A', 'B', 'C', 'D'];
        return nonEmptyCells.map((cell, idx) => {
          const firstP = cell.paragraphs[0];
          const cues = firstP
            ? getFormattingCuesInRange(firstP, 0, Math.min(firstP.text.length, 16))
            : { isUnderline: false, isRed: false, isHighlight: false, color: null };
          return {
            key: labels[idx],
            content: cell.text,
            cues,
          };
        });
      }
    }
  }

  return null;
}

/**
 * Check if a TableBlock holds True/False statements (a), b), c), d)).
 */
function tryExtractTrueFalseFromTable(tableBlock) {
  const statements = [];
  const allCells = tableBlock.rows.flat();
  if (allCells.length < 2 || allCells.length > 8) return null;

  for (const cell of allCells) {
    if (cell.paragraphs.length === 0) continue;
    const firstP = cell.paragraphs[0];
    const extracted = extractTrueFalseStatementsFromParagraph(firstP);
    if (extracted.length > 0) {
      if (cell.paragraphs.length > 1) {
        const extra = cell.paragraphs.slice(1).map((p) => p.trimmed).join(' ');
        extracted[extracted.length - 1].content = `${extracted[extracted.length - 1].content} ${extra}`.trim();
      }
      statements.push(...extracted);
    }
  }

  const keys = new Set(statements.map((s) => s.key));
  if (statements.length >= 2 && (keys.has('a') || keys.has('b'))) {
    return statements;
  }
  return null;
}

/**
 * Serialize sorted questions into Azota-style line-numbered editable markup.
 */
function formatImageTokensForAzota(text) {
  return String(text || '').replace(/\[\[(IMG_\d+)\]\]/g, (_, id) => `[img:$${id}$]`);
}

export function buildAzotaSourceText(questions) {
  const lines = [];
  const p1 = questions.filter((q) => q.type === 'mcq');
  const p2 = questions.filter((q) => q.type === 'true_false');
  const p3 = questions.filter((q) => q.type === 'short_answer');

  if (p1.length > 0) {
    lines.push(`[!b:$PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (${p1.length} câu)$]`);
    p1.forEach((q, idx) => {
      lines.push(`Câu ${idx + 1}. ${formatImageTokensForAzota(q.prompt)}`);
      const opts = q.options || [];
      if (opts.length > 0) {
        const optLine = opts
          .map((o) => {
            const label = q.correctAnswer === o.key ? `*${o.key}.` : `${o.key}.`;
            return `${label} ${formatImageTokensForAzota(o.content)}`;
          })
          .join('    ');
        lines.push(optLine);
      }
      if (q.explanation) {
        lines.push(`Lời giải: ${formatImageTokensForAzota(q.explanation)}`);
      }
    });
  }

  if (p2.length > 0) {
    lines.push(`[!b:$PHẦN II. Câu trắc nghiệm đúng sai (${p2.length} câu)$]`);
    p2.forEach((q, idx) => {
      lines.push(`Câu ${idx + 1}. ${formatImageTokensForAzota(q.prompt)}`);
      const ansMap = (q.correctAnswer && typeof q.correctAnswer === 'object' ? q.correctAnswer : {});
      for (const st of q.statements || []) {
        const isTrue = ansMap[st.key] === true;
        const label = isTrue ? `*${st.key})` : `${st.key})`;
        lines.push(`${label} ${formatImageTokensForAzota(st.content)}`);
      }
      if (q.explanation) {
        lines.push(`Lời giải: ${formatImageTokensForAzota(q.explanation)}`);
      }
    });
  }

  if (p3.length > 0) {
    lines.push(`[!b:$PHẦN III. Câu trắc nghiệm trả lời ngắn (${p3.length} câu)$]`);
    p3.forEach((q, idx) => {
      lines.push(`Câu ${idx + 1}. ${formatImageTokensForAzota(q.prompt)}`);
      if (q.correctAnswer) {
        lines.push(`Đáp án: ${q.correctAnswer}`);
      }
      if (q.explanation) {
        lines.push(`Lời giải: ${formatImageTokensForAzota(q.explanation)}`);
      }
    });
  }

  return lines.join('\n');
}

/**
 * Try to parse an end-of-document Answer Key Table (BẢNG ĐÁP ÁN).
 * Supports formats:
 *  - Compact cells: "1A", "2.B", "3-C", "Câu 1: A"
 *  - Paired rows: Row 0 = ["1", "2", "3"], Row 1 = ["A", "B", "C"]
 */
function tryExtractAnswerKeyTable(tableBlock) {
  const answers = new Map(); // questionNumber (int) -> string answer

  // Pattern 1: Compact cells ("1B", "2.A", "Câu 3: C")
  for (const row of tableBlock.rows) {
    for (const cell of row) {
      const m = cell.text.match(/^(?:Câu\s*)?(\d+)\s*[:.-]?\s*([A-D]|Đ|S|[+-]?\d+(?:[.,]\d+)?)$/i);
      if (m) {
        answers.set(Number(m[1]), m[2].toUpperCase());
      }
    }
  }
  if (answers.size >= 2) return answers;

  // Pattern 2: Paired rows (numbers row followed by answers row)
  for (let r = 0; r + 1 < tableBlock.rows.length; r += 2) {
    const numRow = tableBlock.rows[r];
    const ansRow = tableBlock.rows[r + 1];
    if (numRow.length !== ansRow.length) continue;
    for (let c = 0; c < numRow.length; c++) {
      const numMatch = numRow[c].text.match(/^(?:Câu\s*)?(\d+)\s*[:.]?$/i);
      const ansVal = ansRow[c].text.trim();
      if (numMatch && ansVal && !/^(Câu|Đáp án|STT)$/i.test(ansVal)) {
        answers.set(Number(numMatch[1]), ansVal);
      }
    }
  }

  return answers.size > 0 ? answers : null;
}

/**
 * Parse a True/False explicit answer string like "Đ - S - Đ - S" or "a) Đúng, b) Sai, c) Đúng, d) Sai".
 */
function parseTrueFalseAnswerLine(raw) {
  const result = {};
  const keyedMatches = [...raw.matchAll(/([a-d])\s*[:.)-]\s*(Đúng|Sai|Đ|S|True|False|T|F)/gi)];
  if (keyedMatches.length > 0) {
    for (const m of keyedMatches) {
      const key = m[1].toLowerCase();
      const val = m[2].toLowerCase();
      result[key] = val === 'đúng' || val === 'đ' || val === 'true' || val === 't';
    }
    return result;
  }

  const seqMatches = [...raw.matchAll(/\b(Đúng|Sai|Đ|S|True|False)\b/gi)];
  if (seqMatches.length === 4) {
    const keys = ['a', 'b', 'c', 'd'];
    seqMatches.forEach((m, idx) => {
      const val = m[1].toLowerCase();
      result[keys[idx]] = val === 'đúng' || val === 'đ' || val === 'true';
    });
    return result;
  }

  return null;
}

function createEmptyQuestion(num, part, promptText) {
  const type = part === 2 ? 'true_false' : part === 3 ? 'short_answer' : 'mcq';
  return {
    id: num,
    originalNumber: num,
    part,
    type,
    prompt: promptText.trim(),
    options: type === 'mcq' ? [] : undefined,
    statements: type === 'true_false' ? [] : undefined,
    correctAnswer: type === 'true_false' ? {} : null,
    explanation: '',
    images: [],
    hasUnsupportedImage: false,
    warnings: [],
  };
}

/**
 * Main entry point: Parse a .docx Buffer using pure OOXML + FSM (zero AI API calls).
 */
export async function parseDocxExam(buffer, fileName = 'de-thi.docx') {
  const startedAt = Date.now();
  const zip = await JSZip.loadAsync(buffer);

  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('File .docx không hợp lệ (không tìm thấy word/document.xml).');
  }

  const [docXml, rels, numbering, styleNumMap] = await Promise.all([
    docXmlFile.async('string'),
    buildRelationshipsMap(zip),
    buildNumberingTracker(zip),
    buildStyleNumberingMap(zip),
  ]);

  const orderedDoc = ORDERED_XML_PARSER.parse(docXml);
  const docNode = orderedDoc.find((n) => getTagName(n) === 'w:document');
  const bodyNode = docNode ? findChild(getChildren(docNode, 'w:document'), 'w:body') : null;
  if (!bodyNode) {
    throw new Error('Không tìm thấy nội dung <w:body> trong file .docx.');
  }

  const ctx = {
    zip,
    rels,
    numbering,
    styleNumMap,
    images: new Map(),
    pendingVectorImages: [],
    imageCounter: 0,
    equationCount: 0,
  };

  // Stage 1: Build flat AST of ParagraphBlocks and TableBlocks (unwrapping <w:sdt> containers too)
  const blocks = [];
  async function walkBodyNodes(nodes) {
    for (const child of nodes) {
      const tag = getTagName(child);
      if (tag === 'w:p') {
        const pBlock = await extractParagraphBlock(child, ctx);
        if (pBlock.trimmed) blocks.push(pBlock);
      } else if (tag === 'w:tbl') {
        const tBlock = await extractTableBlock(child, ctx);
        if (tBlock.rows.length > 0) blocks.push(tBlock);
      } else if (tag === 'w:sdt' || tag === 'w:sdtContent') {
        await walkBodyNodes(getChildren(child, tag));
      }
    }
  }
  await walkBodyNodes(getChildren(bodyNode, 'w:body'));

  // Stage 1b: Batch-convert any WMF/EMF (MathType OLE) images to crisp PNGs
  if (ctx.pendingVectorImages.length > 0) {
    const convertedMap = await convertWmfBatchToPng(ctx.pendingVectorImages);
    for (const [imgId, converted] of convertedMap.entries()) {
      const existing = ctx.images.get(imgId);
      if (existing) {
        existing.mime = 'image/png';
        existing.dataUrl = converted.dataUrl;
        existing.unsupported = false;
        // Prefer exact Word XML display dimensions (pt/EMU) over metafile logical dimensions
        const finalWidth = existing.width || converted.width;
        const finalHeight = existing.height || converted.height;
        existing.width = finalWidth;
        existing.height = finalHeight;
        // Any OLE object (<w:object>) or compact WMF/EMF formula renders inline!
        existing.isInlineMath = Boolean(
          existing.fromOleObject || (finalHeight > 0 && finalHeight <= 90 && finalWidth <= 600)
        );
        if (existing.isInlineMath) {
          ctx.equationCount += 1;
        }
      }
    }
    // Re-evaluate hasUnsupportedImage on paragraph blocks
    for (const blk of blocks) {
      if (blk.kind === 'paragraph' && blk.hasUnsupportedImage) {
        blk.hasUnsupportedImage = blk.images.some((img) => img.unsupported);
      }
    }
  }

  return runExamFsmFromBlocks(blocks, {
    fileName,
    images: ctx.images,
    equationCount: ctx.equationCount,
    startedAt,
    sourceType: 'docx',
  });
}

/**
 * Shared Stage 2 + Stage 3 Finite State Machine, Differential Cue Inference,
 * Sorting (Part 1 MCQ -> Part 2 True/False -> Part 3 Short Answer), Validation & Serialization.
 * Reused by both .docx (OOXML) and .pdf (pdfjs-dist) parsers.
 */
export function runExamFsmFromBlocks(blocks, meta = {}) {
  const {
    fileName = 'de-thi.docx',
    images = new Map(),
    equationCount = 0,
    startedAt = Date.now(),
    sourceType = 'docx',
    pageCount = undefined,
  } = meta;

  // Stage 2: Finite State Machine (FSM)
  // States: IDLE | IN_PROMPT | IN_OPTIONS | IN_EXPLANATION | IN_ANSWER_TABLE | IN_IGNORE_SECTION
  let state = 'IDLE';
  let currentPart = 1;
  let answerTablePart = 1; // Tracks which part's answer table we are reading inside HƯỚNG DẪN CHẤM
  let answerTableCodeColIdx = 0; // Column index matching primaryExamCode in multi-code answer tables
  let primaryExamCode = null;
  let skipSubsequentExam = false;
  let currentQuestion = null;
  let detectedTitle = '';
  const questions = [];
  const answerKeyByPart = {
    1: new Map(), // qNum -> 'A'|'B'|'C'|'D'
    2: new Map(), // qNum -> { a, b, c, d }
    3: new Map(), // qNum -> string
  };
  const answerKeyTable = new Map(); // Legacy flat fallback

  function commitCurrentQuestion() {
    if (!currentQuestion) return;
    questions.push(currentQuestion);
    currentQuestion = null;
  }

  function parseCompactTfString(token) {
    const clean = String(token || '').trim().toUpperCase();
    if (!/^[ĐDS]{4}$/.test(clean)) return null;
    const keys = ['a', 'b', 'c', 'd'];
    const obj = {};
    for (let i = 0; i < 4; i++) {
      obj[keys[i]] = clean[i] === 'Đ' || clean[i] === 'D';
    }
    return obj;
  }

  for (const block of blocks) {
    if (block.kind === 'table') {
      // Check if it's an answer key table (at end or after BẢNG ĐÁP ÁN / HƯỚNG DẪN CHẤM header)
      if (state === 'IN_ANSWER_TABLE') {
        const extracted = tryExtractAnswerKeyTable(block);
        if (extracted) {
          for (const [qNum, ans] of extracted.entries()) {
            answerKeyTable.set(qNum, ans);
          }
          continue;
        }
      }

      if (state === 'IN_IGNORE_SECTION' || skipSubsequentExam) {
        continue;
      }

      // Check if it's a 2x2, 1x4, 4x1, or split-cell MCQ option table inside a question
      if (currentQuestion && currentQuestion.type === 'mcq') {
        const allowUnlabeled = currentQuestion.options.length === 0;
        const tblOpts = tryExtractOptionsFromTable(block, allowUnlabeled);
        if (tblOpts) {
          for (const opt of tblOpts) {
            currentQuestion.options.push({ key: opt.key, content: opt.content, _cues: opt.cues });
          }
          state = 'IN_OPTIONS';
          continue;
        }
      }

      // Check if it's a True/False statement table inside a question
      if (currentQuestion && (currentQuestion.type === 'true_false' || (currentQuestion.options?.length || 0) === 0)) {
        const tblTf = tryExtractTrueFalseFromTable(block);
        if (tblTf) {
          currentQuestion.type = 'true_false';
          currentQuestion.part = 2;
          currentQuestion.options = undefined;
          if (!currentQuestion.statements) currentQuestion.statements = [];
          if (!currentQuestion.correctAnswer || typeof currentQuestion.correctAnswer !== 'object') {
            currentQuestion.correctAnswer = {};
          }
          for (const st of tblTf) {
            currentQuestion.statements.push({ key: st.key, content: st.content, _cues: st.cues });
            if (st.explicitAnswer !== null) {
              currentQuestion.correctAnswer[st.key] = st.explicitAnswer;
            }
          }
          state = 'IN_OPTIONS';
          continue;
        }
      }

      // Fallback: check if an unlabelled table at the end is actually an answer key table
      const maybeAns = tryExtractAnswerKeyTable(block);
      if (maybeAns && questions.length > 0) {
        commitCurrentQuestion();
        for (const [qNum, ans] of maybeAns.entries()) {
          answerKeyTable.set(qNum, ans);
        }
        state = 'IN_ANSWER_TABLE';
      }
      continue;
    }

    // Paragraph block
    const line = block.trimmed;

    // 1. Check Answer Table / HƯỚNG DẪN CHẤM header (always overrides skip/ignore so we capture end-of-PDF answers!)
    if (ANSWER_TABLE_HEADER_RE.test(line)) {
      commitCurrentQuestion();
      state = 'IN_ANSWER_TABLE';
      answerTablePart = 1;
      answerTableCodeColIdx = 0;
      continue;
    }

    // 2. Check non-MCQ/non-exam sections (PHẦN IV. Tự luận, MA TRẬN ĐỀ, BẢN ĐẶC TẢ, HƯỚNG DẪN GIẢI CHI TIẾT)
    if (IGNORE_SECTION_HEADER_RE.test(line)) {
      // Note: In HƯỚNG DẪN CHẤM, "HƯỚNG DẪN GIẢI CHI TIẾT" can appear right above Part III's answer table!
      if (state === 'IN_ANSWER_TABLE' && /^HƯỚNG\s*DẪN\s*GIẢI\s*CHI\s*TIẾT/i.test(line)) {
        continue;
      }
      commitCurrentQuestion();
      state = 'IN_IGNORE_SECTION';
      continue;
    }

    // 3. Detect multi-exam-code PDFs (e.g. Mã đề 132 followed later by Mã đề 209)
    if (state !== 'IN_ANSWER_TABLE') {
      const codeMatch = line.match(EXAM_CODE_RE);
      if (codeMatch) {
        const code = codeMatch[1];
        if (!primaryExamCode) {
          primaryExamCode = code;
        } else if (code !== primaryExamCode && questions.length >= 4) {
          // A second shuffled exam code started in the same PDF -> skip duplicate questions, wait for HƯỚNG DẪN CHẤM!
          commitCurrentQuestion();
          skipSubsequentExam = true;
          state = 'IN_IGNORE_SECTION';
          continue;
        }
      }
    }

    // 4. Inside HƯỚNG DẪN CHẤM / BẢNG ĐÁP ÁN: parse multi-column & single-column answer keys for Parts I, II, III
    if (state === 'IN_ANSWER_TABLE') {
      const ansPart = detectPartHeader(line);
      if (ansPart !== null) {
        answerTablePart = ansPart;
        answerTableCodeColIdx = 0;
        continue;
      }

      // Stop reading answer table if detailed solution text ("MĐ 132:", "Câu 1. Cho tứ diện...") starts
      if (/^MĐ\s*\d+\s*:/i.test(line) || QUESTION_START_RE.test(line)) {
        state = 'IN_IGNORE_SECTION';
        continue;
      }

      // Detect column header row: "Câu  Mã đề 132  Mã đề 209  Mã đề 357  Mã đề 485"
      const headerCodes = [...line.matchAll(/Mã\s*đề\s*(\d{2,4})/gi)].map((m) => m[1]);
      if (headerCodes.length > 0) {
        const idx = primaryExamCode ? headerCodes.indexOf(primaryExamCode) : 0;
        answerTableCodeColIdx = idx >= 0 ? idx : 0;
        continue;
      }

      // Parse tabular answer row: "1 C A C A" or "1 ĐSSS ĐSSS SSĐĐ ĐSSS" or "1 6 510 510 510"
      const rowMatch = line.match(/^(\d{1,3})\s+(.+)$/);
      if (rowMatch) {
        const qNum = Number(rowMatch[1]);
        const cols = rowMatch[2].trim().split(/\s+/);
        const picked = cols[answerTableCodeColIdx] ?? cols[0];
        if (picked) {
          if (answerTablePart === 1 && /^[A-D]$/i.test(picked)) {
            answerKeyByPart[1].set(qNum, picked.toUpperCase());
            continue;
          }
          if (answerTablePart === 2) {
            const tfObj = parseCompactTfString(picked);
            if (tfObj) {
              answerKeyByPart[2].set(qNum, tfObj);
              continue;
            }
          }
          if (answerTablePart === 3 && /^[+-]?\d+(?:[.,]\d+)?$/.test(picked)) {
            answerKeyByPart[3].set(qNum, picked);
            continue;
          }
        }
      }

      // Compact inline answer pairs ("1A 2B 3C")
      for (const m of line.matchAll(/(?:Câu\s*)?(\d+)\s*[:.-]?\s*([A-D])\b/gi)) {
        answerKeyTable.set(Number(m[1]), m[2].toUpperCase());
      }
      continue;
    }

    if (state === 'IN_IGNORE_SECTION' || skipSubsequentExam) {
      continue;
    }

    // 5. Check Part headers (PHẦN I / II / III)
    const detectedPart = detectPartHeader(line);
    if (detectedPart !== null) {
      commitCurrentQuestion();
      currentPart = detectedPart;
      state = 'IDLE';
      continue;
    }

    // 3. Check Question start ("Câu 1. ...")
    const qMatch = line.match(QUESTION_START_RE);
    if (qMatch) {
      commitCurrentQuestion();
      const qNum = Number(qMatch[1]);
      const promptRest = qMatch[2] || '';
      currentQuestion = createEmptyQuestion(qNum, currentPart, promptRest);
      if (block.images.length > 0) {
        currentQuestion.images.push(...block.images);
      }
      if (block.hasUnsupportedImage) {
        currentQuestion.hasUnsupportedImage = true;
      }
      state = 'IN_PROMPT';
      continue;
    }

    // Capture exam title before first part/question
    if (state === 'IDLE' && !detectedTitle && questions.length === 0 && line.length >= 6) {
      detectedTitle = line;
      continue;
    }

    // If we are inside an answer table section (plain text lines like "1A 2B 3C")
    if (state === 'IN_ANSWER_TABLE') {
      for (const m of line.matchAll(/(?:Câu\s*)?(\d+)\s*[:.-]?\s*([A-D])\b/gi)) {
        answerKeyTable.set(Number(m[1]), m[2].toUpperCase());
      }
      continue;
    }

    if (!currentQuestion) continue;

    // 4. Check Explanation start
    const expMatch = line.match(EXPLANATION_START_RE);
    if (expMatch) {
      state = 'IN_EXPLANATION';
      currentQuestion.explanation = expMatch[1] ? expMatch[1].trim() : '';
      continue;
    }

    // 5. Check Explicit Answer line ("Đáp án: B", "Đáp án: 8", "Đáp án: Đ - S - Đ - S")
    const ansMatch = line.match(EXPLICIT_ANSWER_RE);
    if (ansMatch) {
      const rawAns = ansMatch[1].trim();
      if (currentQuestion.type === 'mcq') {
        const letter = rawAns.match(/^([A-D])\b/i);
        if (letter) currentQuestion.correctAnswer = letter[1].toUpperCase();
      } else if (currentQuestion.type === 'true_false') {
        const tfMap = parseTrueFalseAnswerLine(rawAns);
        if (tfMap) currentQuestion.correctAnswer = { ...currentQuestion.correctAnswer, ...tfMap };
      } else {
        currentQuestion.correctAnswer = rawAns;
      }
      continue;
    }

    // 6. If in explanation, append to explanation
    if (state === 'IN_EXPLANATION') {
      currentQuestion.explanation = currentQuestion.explanation
        ? `${currentQuestion.explanation}\n${line}`
        : line;
      continue;
    }

    // 7. Check True/False statements (a), b), c), d)) — auto-upgrade even if PHẦN II header was missing!
    if (
      currentQuestion.type === 'true_false' ||
      (currentQuestion.type === 'mcq' && (currentQuestion.options?.length || 0) === 0) ||
      currentQuestion.type === 'short_answer'
    ) {
      const stmts = extractTrueFalseStatementsFromParagraph(block);
      if (stmts.length > 0) {
        if (currentQuestion.type !== 'true_false') {
          currentQuestion.type = 'true_false';
          currentQuestion.part = 2;
          currentQuestion.options = undefined;
          currentQuestion.statements = [];
          currentQuestion.correctAnswer = {};
        }
        for (const s of stmts) {
          currentQuestion.statements.push({ key: s.key, content: s.content, _cues: s.cues });
          if (s.explicitAnswer !== null) {
            currentQuestion.correctAnswer[s.key] = s.explicitAnswer;
          }
        }
        state = 'IN_OPTIONS';
        continue;
      }
    }

    // 8. Check MCQ options (A., B., C., D.) — auto-upgrade if A-D options appear
    if (currentQuestion.type === 'mcq' || (currentQuestion.type === 'short_answer' && !currentQuestion.correctAnswer)) {
      const opts = extractMcqOptionsFromParagraph(block);
      if (opts.length > 0) {
        if (currentQuestion.type !== 'mcq') {
          currentQuestion.type = 'mcq';
          currentQuestion.part = 1;
          currentQuestion.statements = undefined;
          currentQuestion.options = [];
          currentQuestion.correctAnswer = null;
        }
        for (const o of opts) {
          currentQuestion.options.push({ key: o.key, content: o.content, _cues: o.cues });
        }
        state = 'IN_OPTIONS';
        continue;
      }
    }

    // 9. Otherwise append continuation text to current prompt or last option
    if (block.images.length > 0) {
      currentQuestion.images.push(...block.images);
    }
    if (block.hasUnsupportedImage) {
      currentQuestion.hasUnsupportedImage = true;
    }

    if (state === 'IN_PROMPT') {
      currentQuestion.prompt = currentQuestion.prompt
        ? `${currentQuestion.prompt}\n${line}`
        : line;
    } else if (state === 'IN_OPTIONS') {
      if (currentQuestion.type === 'mcq' && currentQuestion.options.length > 0) {
        const last = currentQuestion.options[currentQuestion.options.length - 1];
        last.content = `${last.content} ${line}`.trim();
      } else if (currentQuestion.type === 'true_false' && currentQuestion.statements.length > 0) {
        const last = currentQuestion.statements[currentQuestion.statements.length - 1];
        last.content = `${last.content} ${line}`.trim();
      }
    }
  }

  commitCurrentQuestion();

  // Stage 3: Infer missing types, Backfill answers, Sort (mcq -> true_false -> short_answer), & Validate
  const orderKeys = ['A', 'B', 'C', 'D'];
  const tfKeys = ['a', 'b', 'c', 'd'];

  // 3a. Reclassify unlabelled short-answer questions & backfill answer table before sorting
  for (const q of questions) {
    if (
      q.type === 'mcq' &&
      (!q.options || q.options.length === 0) &&
      (!q.statements || q.statements.length === 0)
    ) {
      // No A-D options and no a-d statements -> treat as short_answer if it has a non-MCQ answer or explicit short answer
      const tableAns = answerKeyTable.get(q.originalNumber);
      if (q.correctAnswer && !/^[A-D]$/i.test(String(q.correctAnswer))) {
        q.type = 'short_answer';
        q.part = 3;
        q.options = undefined;
      } else if (tableAns && !/^[A-D]$/i.test(tableAns)) {
        q.type = 'short_answer';
        q.part = 3;
        q.options = undefined;
        q.correctAnswer = tableAns;
      }
    }

    // Enforce strict part <-> type mapping
    if (q.type === 'mcq') q.part = 1;
    else if (q.type === 'true_false') q.part = 2;
    else q.part = 3;

    // Backfill from HƯỚNG DẪN CHẤM (per-part answer tables) & BẢNG ĐÁP ÁN before reordering
    const partSpecificAns = answerKeyByPart[q.part]?.get(q.originalNumber);
    if (partSpecificAns) {
      if (q.type === 'mcq' && !q.correctAnswer) {
        q.correctAnswer = partSpecificAns;
      } else if (q.type === 'true_false' && Object.keys(q.correctAnswer || {}).length === 0) {
        q.correctAnswer = { ...partSpecificAns };
      } else if (q.type === 'short_answer' && !q.correctAnswer) {
        q.correctAnswer = partSpecificAns;
      }
    }

    const tableAns = answerKeyTable.get(q.originalNumber);
    if (tableAns) {
      if (q.type === 'mcq' && !q.correctAnswer && /^[A-D]$/i.test(tableAns)) {
        q.correctAnswer = tableAns.toUpperCase();
      } else if (q.type === 'short_answer' && !q.correctAnswer && !/^[A-D]$/i.test(tableAns)) {
        q.correctAnswer = tableAns;
      }
    }
  }

  // 3b. Stable sort strictly in order: Part 1 (Trắc nghiệm) -> Part 2 (Đúng/Sai) -> Part 3 (Trả lời ngắn)
  const TYPE_ORDER = { mcq: 1, true_false: 2, short_answer: 3 };
  const sortedQuestions = questions
    .map((q, originalIdx) => ({ q, originalIdx }))
    .sort((a, b) => {
      const diff = (TYPE_ORDER[a.q.type] || 9) - (TYPE_ORDER[b.q.type] || 9);
      return diff !== 0 ? diff : a.originalIdx - b.originalIdx;
    })
    .map((item) => item.q);

  const partCounters = { 1: 0, 2: 0, 3: 0 };

  sortedQuestions.forEach((q, idx) => {
    q.id = idx + 1;
    partCounters[q.part] = (partCounters[q.part] || 0) + 1;
    q.partIndex = partCounters[q.part];

    // For True/False: if at least one statement was underlined/marked true, default unmarked statements to false
    if (q.type === 'true_false') {
      const markedKeys = Object.keys(q.correctAnswer || {});
      if (markedKeys.length > 0 && markedKeys.length < 4) {
        for (const k of tfKeys) {
          if (q.correctAnswer[k] === undefined) {
            q.correctAnswer[k] = false;
          }
        }
      }
    }

    // Validation diagnostics
    if (!q.prompt) {
      q.warnings.push('Nội dung câu hỏi đang bị trống.');
    }

    if (q.type === 'mcq') {
      // Deduplicate & sort options A -> D
      const seen = new Map();
      for (const opt of q.options) {
        if (!seen.has(opt.key)) seen.set(opt.key, opt);
      }
      const deduped = orderKeys.filter((k) => seen.has(k)).map((k) => seen.get(k));

      // Smart differential answer-key inference (avoids false-positives when ALL 4 labels share blue/red color!)
      if (!q.correctAnswer && deduped.length >= 2) {
        const underlined = deduped.filter((o) => o._cues?.isUnderline);
        const highlighted = deduped.filter((o) => o._cues?.isHighlight);
        const red = deduped.filter((o) => o._cues?.isRed);
        if (underlined.length === 1) {
          q.correctAnswer = underlined[0].key;
        } else if (highlighted.length === 1) {
          q.correctAnswer = highlighted[0].key;
        } else if (red.length === 1) {
          q.correctAnswer = red[0].key;
        } else {
          // Check if exactly 1 option has a unique non-black color distinct from the others
          const colorCounts = new Map();
          for (const o of deduped) {
            const c = o._cues?.color || '__default__';
            colorCounts.set(c, (colorCounts.get(c) || 0) + 1);
          }
          const uniqueColored = deduped.filter(
            (o) => o._cues?.color && colorCounts.get(o._cues.color) === 1
          );
          if (uniqueColored.length === 1) {
            q.correctAnswer = uniqueColored[0].key;
          }
        }
      }

      // Strip internal _cues
      q.options = deduped.map(({ key, content }) => ({ key, content }));

      if (q.options.length < 4) {
        q.warnings.push(`Thiếu phương án trắc nghiệm (tìm thấy ${q.options.length}/4).`);
      }
      if (!q.correctAnswer) {
        q.warnings.push('Chưa nhận diện được đáp án đúng (hãy gạch chân/tô đỏ hoặc chọn thủ công).');
      }
    } else if (q.type === 'true_false') {
      const seen = new Map();
      for (const st of q.statements) {
        if (!seen.has(st.key)) seen.set(st.key, st);
      }
      const deduped = tfKeys.filter((k) => seen.has(k)).map((k) => seen.get(k));

      // Differential True/False cue inference (avoids marking all 4 as True when all 4 labels share blue styling!)
      const existingAns = q.correctAnswer && typeof q.correctAnswer === 'object' ? q.correctAnswer : {};
      if (Object.keys(existingAns).length === 0 && deduped.length > 0) {
        const underlined = deduped.filter((s) => s._cues?.isUnderline);
        const highlighted = deduped.filter((s) => s._cues?.isHighlight);
        const red = deduped.filter((s) => s._cues?.isRed);
        if (underlined.length > 0 && underlined.length < deduped.length) {
          for (const s of deduped) existingAns[s.key] = Boolean(s._cues?.isUnderline);
        } else if (underlined.length === deduped.length && deduped.length === 4) {
          for (const s of deduped) existingAns[s.key] = true;
        } else if (highlighted.length > 0 && highlighted.length < deduped.length) {
          for (const s of deduped) existingAns[s.key] = Boolean(s._cues?.isHighlight);
        } else if (red.length > 0 && red.length < deduped.length) {
          for (const s of deduped) existingAns[s.key] = Boolean(s._cues?.isRed);
        }
      } else if (Object.keys(existingAns).length > 0 && Object.keys(existingAns).length < 4) {
        for (const k of tfKeys) {
          if (existingAns[k] === undefined) existingAns[k] = false;
        }
      }
      q.correctAnswer = existingAns;
      q.statements = deduped.map(({ key, content }) => ({ key, content }));

      if (q.statements.length < 4) {
        q.warnings.push(`Thiếu mệnh đề Đúng/Sai (tìm thấy ${q.statements.length}/4).`);
      }
      if (Object.keys(q.correctAnswer || {}).length === 0) {
        q.warnings.push('Chưa có đáp án Đúng/Sai cho các ý a, b, c, d.');
      }
    } else if (q.type === 'short_answer') {
      q.placeholder = 'Nhập đáp án';
      if (!q.correctAnswer) {
        q.warnings.push('Chưa có đáp án trả lời ngắn (thêm dòng "Đáp án: ..." hoặc nhập thủ công).');
      }
    }

    if (q.hasUnsupportedImage) {
      q.warnings.push('Câu hỏi chứa ảnh WMF/EMF (thường là MathType cũ) không hiển thị trực tiếp trên trình duyệt.');
    }
  });

  const byPart = { 1: 0, 2: 0, 3: 0 };
  let withAnswers = 0;
  let warningCount = 0;
  for (const q of sortedQuestions) {
    byPart[q.part] = (byPart[q.part] || 0) + 1;
    const hasAns =
      q.type === 'true_false'
        ? Object.keys(q.correctAnswer || {}).length === 4
        : Boolean(q.correctAnswer);
    if (hasAns) withAnswers += 1;
    if (q.warnings.length > 0) warningCount += 1;
  }

  return {
    title: detectedTitle || fileName.replace(/\.(docx|pdf)$/i, ''),
    fileName,
    sourceType,
    sourceText: buildAzotaSourceText(sortedQuestions),
    questions: sortedQuestions,
    images: Object.fromEntries(images.entries()),
    stats: {
      totalQuestions: sortedQuestions.length,
      byPart,
      withAnswers,
      warningCount,
      imageCount: images.size,
      equationCount,
      pageCount,
      parseTimeMs: Date.now() - startedAt,
    },
  };
}
