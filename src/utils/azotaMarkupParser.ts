export interface ParsedMcqOption {
  key: 'A' | 'B' | 'C' | 'D';
  content: string;
}

export interface ParsedTfStatement {
  key: 'a' | 'b' | 'c' | 'd';
  content: string;
}

export interface ParsedQuestion {
  id: number;
  partIndex?: number;
  originalNumber: number;
  part: 1 | 2 | 3;
  type: 'mcq' | 'true_false' | 'short_answer';
  prompt: string;
  options?: ParsedMcqOption[];
  statements?: ParsedTfStatement[];
  correctAnswer: string | Record<string, boolean> | null;
  explanation?: string;
  warnings: string[];
}

const QUESTION_RE = /^(?:Câu|Bài)\s*(\d+)\s*[:.)]\s*(.*)$/i;
const EXPLANATION_RE = /^(?:Lời\s*giải|Hướng\s*dẫn\s*giải|HDG|Giải)\s*[:.]?\s*(.*)$/i;
const EXPLICIT_ANSWER_RE = /^(?:Đáp\s*án|Chọn|ĐA|Trả\s*lời)\s*[:.]?\s*(.+)$/i;

/** Strip Azota formatting wrappers like [!b:$text$], [!b:u:$text$], [!b:i:$text$] -> text */
function stripAzotaTags(line: string): string {
  return line.replace(/\[![a-z:]+:\$([^$]*)\$\]/gi, '$1').trim();
}

function detectPartFromLine(rawLine: string): 1 | 2 | 3 | null {
  const clean = stripAzotaTags(rawLine);
  if (QUESTION_RE.test(clean)) return null;
  if (/^(?:PHẦN|Phần)\s*(?:III|3|C)\b|trả\s*lời\s*ngắn/i.test(clean)) return 3;
  if (/^(?:PHẦN|Phần)\s*(?:II|2|B)\b|đúng\s*[-/]?\s*sai/i.test(clean) && !/xét\s*tính\s*đúng/i.test(clean)) return 2;
  if (/^(?:PHẦN|Phần)\s*(?:I|1|A)\b|nhiều\s*phương\s*án\s*lựa\s*chọn/i.test(clean)) return 1;
  return null;
}

function parseMcqLine(rawLine: string): Array<{ key: 'A' | 'B' | 'C' | 'D'; content: string; isCorrect: boolean }> {
  const regex = /(?:^|[\t]|\s{2,}|(?<=\$\]|\$)\s+)(\*?)([A-D])\s*[.)]\s*/g;
  const matches: Array<{
    key: 'A' | 'B' | 'C' | 'D';
    isCorrect: boolean;
    matchStart: number;
    contentStart: number;
  }> = [];

  let m: RegExpExecArray | null;
  while ((m = regex.exec(rawLine)) !== null) {
    const hasStar = m[1] === '*';
    const key = m[2] as 'A' | 'B' | 'C' | 'D';
    matches.push({
      key,
      isCorrect: hasStar,
      matchStart: m.index,
      contentStart: m.index + m[0].length,
    });
  }

  if (matches.length === 0 || matches[0].matchStart > 4) return [];

  return matches.map((cur, idx) => {
    const next = matches[idx + 1];
    const end = next ? next.matchStart : rawLine.length;
    const content = rawLine.slice(cur.contentStart, end).trim();
    return { key: cur.key, content, isCorrect: cur.isCorrect };
  });
}

function parseTfLine(rawLine: string): Array<{ key: 'a' | 'b' | 'c' | 'd'; content: string; answer: boolean }> {
  const regex = /(?:^|[\t]|\s{2,})(\*?)([a-d])\s*[.)]\s*/g;
  const matches: Array<{
    key: 'a' | 'b' | 'c' | 'd';
    hasStar: boolean;
    matchStart: number;
    contentStart: number;
  }> = [];

  let m: RegExpExecArray | null;
  while ((m = regex.exec(rawLine)) !== null) {
    const hasStar = m[1] === '*';
    const key = m[2] as 'a' | 'b' | 'c' | 'd';
    matches.push({
      key,
      hasStar,
      matchStart: m.index,
      contentStart: m.index + m[0].length,
    });
  }

  if (matches.length === 0 || matches[0].matchStart > 4) return [];

  return matches.map((cur, idx) => {
    const next = matches[idx + 1];
    const end = next ? next.matchStart : rawLine.length;
    const content = rawLine.slice(cur.contentStart, end).trim();
    // Strict rule: * before a)/b)/c)/d) means True (Đúng), without * means False (Sai)
    return { key: cur.key, content, answer: cur.hasStar };
  });
}

function createQuestion(num: number, part: 1 | 2 | 3, prompt: string): ParsedQuestion {
  const type = part === 2 ? 'true_false' : part === 3 ? 'short_answer' : 'mcq';
  return {
    id: num,
    originalNumber: num,
    part,
    type,
    prompt: prompt.trim(),
    options: type === 'mcq' ? [] : undefined,
    statements: type === 'true_false' ? [] : undefined,
    correctAnswer: type === 'true_false' ? {} : null,
    explanation: '',
    warnings: [],
  };
}

/**
 * Live-parse Azota editor text into sorted questions (Part 1 MCQ -> Part 2 True/False -> Part 3 Short Answer).
 */
export function parseAzotaMarkup(sourceText: string): ParsedQuestion[] {
  const rawLines = sourceText.split(/\r?\n/);
  let currentPart: 1 | 2 | 3 = 1;
  let state: 'IDLE' | 'PROMPT' | 'OPTIONS' | 'EXPLANATION' = 'IDLE';
  let current: ParsedQuestion | null = null;
  const questions: ParsedQuestion[] = [];

  const commit = () => {
    if (current) {
      questions.push(current);
      current = null;
    }
  };

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const partDetected = detectPartFromLine(trimmed);
    if (partDetected !== null) {
      commit();
      currentPart = partDetected;
      state = 'IDLE';
      continue;
    }

    const cleanLine = stripAzotaTags(trimmed);
    const qMatch = cleanLine.match(QUESTION_RE);
    if (qMatch) {
      commit();
      // Preserve raw markup in prompt after stripping leading "Câu N."
      const promptRaw = trimmed.replace(/^(?:\[![a-z:]+:\$)?(?:Câu|Bài)\s*\d+\s*[:.)](?:\$\])?\s*/i, '');
      current = createQuestion(Number(qMatch[1]), currentPart, promptRaw);
      state = 'PROMPT';
      continue;
    }

    if (!current) continue;

    const expMatch = cleanLine.match(EXPLANATION_RE);
    if (expMatch) {
      state = 'EXPLANATION';
      current.explanation = expMatch[1] ? expMatch[1].trim() : '';
      continue;
    }

    const ansMatch = cleanLine.match(EXPLICIT_ANSWER_RE);
    if (ansMatch) {
      const rawAns = ansMatch[1].trim();
      if (current.type === 'mcq') {
        const letter = rawAns.match(/^([A-D])\b/i);
        if (letter) current.correctAnswer = letter[1].toUpperCase();
      } else if (current.type === 'true_false') {
        const ansObj: Record<string, boolean> =
          typeof current.correctAnswer === 'object' && current.correctAnswer ? { ...current.correctAnswer } : {};
        for (const m of rawAns.matchAll(/([a-d])\s*[:.)-]\s*(Đúng|Sai|Đ|S|True|False|T|F)/gi)) {
          const val = m[2].toLowerCase();
          ansObj[m[1].toLowerCase()] = val === 'đúng' || val === 'đ' || val === 'true' || val === 't';
        }
        current.correctAnswer = ansObj;
      } else {
        current.correctAnswer = rawAns;
      }
      continue;
    }

    if (state === 'EXPLANATION') {
      current.explanation = current.explanation ? `${current.explanation}\n${trimmed}` : trimmed;
      continue;
    }

    // Try True/False statements (auto-upgrade even without PHẦN II header)
    if (current.type === 'true_false' || (current.options?.length || 0) === 0) {
      const stmts = parseTfLine(trimmed);
      if (stmts.length > 0) {
        if (current.type !== 'true_false') {
          current.type = 'true_false';
          current.part = 2;
          current.options = undefined;
          current.statements = [];
          current.correctAnswer = {};
        }
        const ansMap = (current.correctAnswer || {}) as Record<string, boolean>;
        for (const s of stmts) {
          current.statements!.push({ key: s.key, content: s.content });
          if (s.answer !== null) ansMap[s.key] = s.answer;
        }
        current.correctAnswer = ansMap;
        state = 'OPTIONS';
        continue;
      }
    }

    // Try MCQ options
    if (current.type === 'mcq' || (current.type === 'short_answer' && !current.correctAnswer)) {
      const opts = parseMcqLine(trimmed);
      if (opts.length > 0) {
        if (current.type !== 'mcq') {
          current.type = 'mcq';
          current.part = 1;
          current.statements = undefined;
          current.options = [];
          current.correctAnswer = null;
        }
        for (const o of opts) {
          current.options!.push({ key: o.key, content: o.content });
          if (o.isCorrect && !current.correctAnswer) {
            current.correctAnswer = o.key;
          }
        }
        state = 'OPTIONS';
        continue;
      }
    }

    // Append continuation line
    if (state === 'PROMPT') {
      current.prompt = current.prompt ? `${current.prompt}\n${trimmed}` : trimmed;
    } else if (state === 'OPTIONS') {
      if (current.type === 'mcq' && current.options && current.options.length > 0) {
        current.options[current.options.length - 1].content += ` ${trimmed}`;
      } else if (current.type === 'true_false' && current.statements && current.statements.length > 0) {
        current.statements[current.statements.length - 1].content += ` ${trimmed}`;
      }
    }
  }

  commit();

  // Stable sort strictly: MCQ (1) -> True/False (2) -> Short Answer (3)
  const TYPE_ORDER = { mcq: 1, true_false: 2, short_answer: 3 };
  const sorted = questions
    .map((q, idx) => {
      if (q.type === 'mcq' && (!q.options || q.options.length === 0) && q.correctAnswer && !/^[A-D]$/i.test(String(q.correctAnswer))) {
        q.type = 'short_answer';
        q.part = 3;
        q.options = undefined;
      }
      q.part = q.type === 'mcq' ? 1 : q.type === 'true_false' ? 2 : 3;
      return { q, idx };
    })
    .sort((a, b) => {
      const diff = TYPE_ORDER[a.q.type] - TYPE_ORDER[b.q.type];
      return diff !== 0 ? diff : a.idx - b.idx;
    })
    .map((item) => item.q);

  const orderKeys: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
  const tfKeys: Array<'a' | 'b' | 'c' | 'd'> = ['a', 'b', 'c', 'd'];
  const partCounters = { 1: 0, 2: 0, 3: 0 };

  sorted.forEach((q, idx) => {
    q.id = idx + 1;
    partCounters[q.part] += 1;
    q.partIndex = partCounters[q.part];
    q.warnings = [];

    if (!q.prompt) q.warnings.push('Nội dung câu hỏi đang bị trống.');

    if (q.type === 'mcq') {
      const seen = new Map<string, ParsedMcqOption>();
      for (const o of q.options || []) {
        if (!seen.has(o.key)) seen.set(o.key, o);
      }
      q.options = orderKeys.filter((k) => seen.has(k)).map((k) => seen.get(k)!);
      if (q.options.length < 4) q.warnings.push(`Thiếu phương án trắc nghiệm (tìm thấy ${q.options.length}/4).`);
      if (!q.correctAnswer) q.warnings.push('Chưa đánh dấu đáp án đúng (thêm dấu * trước A./B./C./D. hoặc chọn bên phải).');
    } else if (q.type === 'true_false') {
      const seen = new Map<string, ParsedTfStatement>();
      for (const s of q.statements || []) {
        if (!seen.has(s.key)) seen.set(s.key, s);
      }
      q.statements = tfKeys.filter((k) => seen.has(k)).map((k) => seen.get(k)!);
      const ansObj = (typeof q.correctAnswer === 'object' && q.correctAnswer ? q.correctAnswer : {}) as Record<string, boolean>;
      // Any statement without * is strictly false (Sai)
      for (const st of q.statements) {
        if (ansObj[st.key] === undefined) ansObj[st.key] = false;
      }
      q.correctAnswer = ansObj;
      if (q.statements.length < 4) q.warnings.push(`Thiếu mệnh đề Đúng/Sai (tìm thấy ${q.statements.length}/4).`);
    } else {
      if (!q.correctAnswer || !String(q.correctAnswer).trim()) {
        q.warnings.push('Chưa có đáp án trả lời ngắn (thêm dòng "Đáp án: ...").');
      }
    }
  });

  return sorted;
}

function normalizeImgToken(text: string): string {
  return String(text || '').replace(/\[\[(IMG_\d+)\]\]/g, (_, id) => `[img:$${id}$]`);
}

/**
 * Serialize questions back to canonical sorted Azota-style markup (PHẦN I -> PHẦN II -> PHẦN III).
 */
export function serializeToAzotaMarkup(questions: ParsedQuestion[]): string {
  const lines: string[] = [];
  const p1 = questions.filter((q) => q.type === 'mcq');
  const p2 = questions.filter((q) => q.type === 'true_false');
  const p3 = questions.filter((q) => q.type === 'short_answer');

  if (p1.length > 0) {
    lines.push(`[!b:$PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (${p1.length} câu)$]`);
    p1.forEach((q, idx) => {
      lines.push(`Câu ${idx + 1}. ${normalizeImgToken(q.prompt)}`);
      const opts = q.options || [];
      if (opts.length > 0) {
        lines.push(
          opts
            .map((o) => `${q.correctAnswer === o.key ? `*${o.key}.` : `${o.key}.`} ${normalizeImgToken(o.content)}`)
            .join('    ')
        );
      }
      if (q.explanation) lines.push(`Lời giải: ${normalizeImgToken(q.explanation)}`);
    });
  }

  if (p2.length > 0) {
    lines.push(`[!b:$PHẦN II. Câu trắc nghiệm đúng sai (${p2.length} câu)$]`);
    p2.forEach((q, idx) => {
      lines.push(`Câu ${idx + 1}. ${normalizeImgToken(q.prompt)}`);
      const ansMap = (typeof q.correctAnswer === 'object' && q.correctAnswer ? q.correctAnswer : {}) as Record<
        string,
        boolean
      >;
      for (const st of q.statements || []) {
        const label = ansMap[st.key] === true ? `*${st.key})` : `${st.key})`;
        lines.push(`${label} ${normalizeImgToken(st.content)}`);
      }
      if (q.explanation) lines.push(`Lời giải: ${normalizeImgToken(q.explanation)}`);
    });
  }

  if (p3.length > 0) {
    lines.push(`[!b:$PHẦN III. Câu trắc nghiệm trả lời ngắn (${p3.length} câu)$]`);
    p3.forEach((q, idx) => {
      lines.push(`Câu ${idx + 1}. ${normalizeImgToken(q.prompt)}`);
      if (q.correctAnswer) {
        lines.push(`Đáp án: ${q.correctAnswer}`);
      }
      if (q.explanation) lines.push(`Lời giải: ${normalizeImgToken(q.explanation)}`);
    });
  }

  return lines.join('\n');
}

/**
 * Find the 0-based line index of a specific question (part, partIndex) in Azota editor text.
 */
export function findQuestionLineInMarkup(
  sourceText: string,
  targetPart: 1 | 2 | 3,
  targetPartIndex: number
): number {
  const lines = sourceText.split(/\r?\n/);
  let currentPart: 1 | 2 | 3 = 1;
  const partCounters: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;

    const detected = detectPartFromLine(trimmed);
    if (detected !== null) {
      currentPart = detected;
      continue;
    }

    const clean = stripAzotaTags(trimmed);
    if (QUESTION_RE.test(clean)) {
      partCounters[currentPart] += 1;
      if (currentPart === targetPart && partCounters[currentPart] === targetPartIndex) {
        return i;
      }
    }
  }
  return -1;
}

/**
 * Given a 0-based cursor line index in Azota editor text, return which (part, partIndex) question it belongs to.
 */
export function findQuestionRefAtLine(
  sourceText: string,
  lineIndex: number
): { part: 1 | 2 | 3; partIndex: number } | null {
  const lines = sourceText.split(/\r?\n/);
  let currentPart: 1 | 2 | 3 = 1;
  const partCounters: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  let active: { part: 1 | 2 | 3; partIndex: number } | null = null;

  const limit = Math.min(lineIndex, lines.length - 1);
  for (let i = 0; i <= limit; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;

    const detected = detectPartFromLine(trimmed);
    if (detected !== null) {
      currentPart = detected;
      continue;
    }

    const clean = stripAzotaTags(trimmed);
    if (QUESTION_RE.test(clean)) {
      partCounters[currentPart] += 1;
      active = { part: currentPart, partIndex: partCounters[currentPart] };
    }
  }
  return active;
}
