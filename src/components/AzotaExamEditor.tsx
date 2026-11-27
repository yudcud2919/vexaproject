import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { ArrowDownWideNarrow, Asterisk, Sigma, Upload } from 'lucide-react';

export interface AzotaExamEditorHandle {
  scrollToLine: (lineIndex: number) => void;
}

interface AzotaExamEditorProps {
  value: string;
  onChange: (next: string) => void;
  onUploadClick: () => void;
  onSortCanonical: () => void;
  activeLine?: number | null;
  onCursorLineChange?: (lineIndex: number) => void;
}

const LINE_HEIGHT_PX = 24; // Tailwind leading-6 = 1.5rem = 24px

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Highlights Azota exam markup line-by-line:
 *  - "Câu 1." in blue bold
 *  - "*A." / "*a)" (correct answers) in emerald bold with subtle highlight
 *  - "A.", "B.", "C.", "D." in red bold
 *  - "a)", "b)", "c)", "d)" in purple bold
 *  - "[!b:$...$]", "[img:$...$]", "$...$" in crimson/rose
 */
function highlightAzotaLine(line: string): string {
  const escaped = escapeHtml(line);
  const tokenRe =
    /(\[![a-z:]+:\$[^$\n]*\$\]|\[img:\$[^$\n]*\$\]|\$\$[^$\n]+\$\$|\$(?!\s)[^$\n]+?(?<!\s)\$|\b(?:Câu|Bài)\s+\d+\s*[:.)]|(?:^|(?<=\s))\*[A-D]\.(?=\s|$)|(?:^|(?<=\s))[A-D]\.(?=\s|$)|(?:^|(?<=\s))\*[a-d][.)](?=\s|$)|(?:^|(?<=\s))[a-d]\)(?=\s|$))/gi;

  return escaped.replace(tokenRe, (match) => {
    if (match.startsWith('[!') || match.startsWith('[img:')) {
      return `<span class="text-rose-700">${match}</span>`;
    }
    if (match.startsWith('$')) {
      return `<span class="text-rose-600">${match}</span>`;
    }
    if (/^(?:Câu|Bài)\s+\d+/i.test(match)) {
      return `<span class="font-bold text-blue-700">${match}</span>`;
    }
    if (/^\*[A-D]\.$/.test(match) || /^\*[a-d][.)]$/.test(match)) {
      return `<span class="rounded bg-emerald-100 px-0.5 font-bold text-emerald-700">${match}</span>`;
    }
    if (/^[A-D]\.$/.test(match)) {
      return `<span class="font-bold text-red-600">${match}</span>`;
    }
    if (/^[a-d]\)$/.test(match)) {
      return `<span class="font-bold text-purple-700">${match}</span>`;
    }
    return match;
  });
}

export const AzotaExamEditor = forwardRef<AzotaExamEditorHandle, AzotaExamEditorProps>(
  ({ value, onChange, onUploadClick, onSortCanonical, activeLine = null, onCursorLineChange }, ref) => {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const preRef = useRef<HTMLPreElement | null>(null);
    const gutterRef = useRef<HTMLDivElement | null>(null);
    const lastReportedLineRef = useRef<number>(-1);

    const lines = useMemo(() => value.split('\n'), [value]);
    const highlightedHtml = useMemo(
      () =>
        lines
          .map((line, idx) => {
            const inner = highlightAzotaLine(line) || '&nbsp;';
            const isActive = activeLine !== null && idx === activeLine;
            return `<div data-line="${idx}" class="min-h-[24px]${
              isActive ? ' -mx-3.5 bg-blue-50/95 px-3.5 ring-1 ring-inset ring-blue-300' : ''
            }">${inner}</div>`;
          })
          .join(''),
      [lines, activeLine]
    );

    function syncScroll() {
      const ta = textareaRef.current;
      if (!ta) return;
      if (preRef.current) {
        preRef.current.scrollTop = ta.scrollTop;
        preRef.current.scrollLeft = ta.scrollLeft;
      }
      if (gutterRef.current) {
        gutterRef.current.scrollTop = ta.scrollTop;
      }
    }

    useImperativeHandle(ref, () => ({
      scrollToLine(lineIndex: number) {
        const ta = textareaRef.current;
        const pre = preRef.current;
        if (!ta || lineIndex < 0) return;

        // Measure the exact wrapped DOM offsetTop of the target logical line inside <pre>
        const lineEl = pre?.querySelector(`[data-line="${lineIndex}"]`) as HTMLElement | null;
        let targetTop: number;
        if (lineEl) {
          targetTop = Math.max(0, lineEl.offsetTop - ta.clientHeight / 2 + lineEl.offsetHeight / 2);
        } else {
          targetTop = Math.max(0, lineIndex * LINE_HEIGHT_PX - ta.clientHeight / 2);
        }

        ta.scrollTo({ top: targetTop, behavior: 'smooth' });
        // Keep overlay & gutter locked during smooth scroll
        requestAnimationFrame(syncScroll);
        window.setTimeout(syncScroll, 80);
        window.setTimeout(syncScroll, 200);
        window.setTimeout(syncScroll, 380);
      },
    }));

    function reportCursorLine(sourceValue?: string) {
      if (!onCursorLineChange) return;
      const ta = textareaRef.current;
      if (!ta) return;
      const text = sourceValue ?? value;
      const pos = ta.selectionStart ?? 0;
      const lineIdx = text.slice(0, pos).split('\n').length - 1;
      if (lineIdx !== lastReportedLineRef.current) {
        lastReportedLineRef.current = lineIdx;
        onCursorLineChange(lineIdx);
      }
    }

    function insertAtCursor(snippet: string, prefixStar = false) {
      const ta = textareaRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const selected = value.slice(start, end);
      const inserted = prefixStar
        ? selected
          ? selected.startsWith('*')
            ? selected.slice(1)
            : `*${selected}`
          : '*'
        : snippet;
      const next = value.slice(0, start) + inserted + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        ta.focus();
        const pos = start + inserted.length;
        ta.setSelectionRange(pos, pos);
        reportCursorLine(next);
      });
    }

    return (
      <div className="flex h-[calc(100vh-146px)] min-h-[560px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {/* Azota-style Top Toolbar */}
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50/80 px-2 py-1.5 text-xs font-medium text-slate-700">
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1 hover:border-slate-200 hover:bg-white"
          >
            <Upload className="h-3.5 w-3.5 text-slate-600" />
            Upload
          </button>

          <div className="h-4 w-px bg-slate-200" />

          <button
            type="button"
            onClick={() => insertAtCursor('$\\frac{a}{b}$')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1 hover:border-slate-200 hover:bg-white"
            title="Chèn công thức LaTeX tại vị trí con trỏ"
          >
            <Sigma className="h-3.5 w-3.5 text-slate-600" />
            Chèn công thức
          </button>

          <div className="h-4 w-px bg-slate-200" />

          <button
            type="button"
            onClick={() => insertAtCursor('*', true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1 text-emerald-700 hover:border-emerald-200 hover:bg-emerald-50"
            title="Thêm dấu * trước A./B./C./D. hoặc a)/b)/c)/d) để đánh dấu đáp án đúng"
          >
            <Asterisk className="h-3.5 w-3.5" />
            Đánh dấu đúng (*)
          </button>

          <div className="h-4 w-px bg-slate-200" />

          <button
            type="button"
            onClick={onSortCanonical}
            className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1 text-azota-700 hover:border-azota-200 hover:bg-azota-50"
            title="Sắp xếp lại chuẩn thứ tự: Trắc nghiệm → Đúng sai → Trả lời ngắn"
          >
            <ArrowDownWideNarrow className="h-3.5 w-3.5" />
            Sắp xếp I → II → III
          </button>
        </div>

        {/* Line-numbered Syntax-Highlighted Editor */}
        <div className="relative flex flex-1 overflow-hidden bg-white font-mono text-[13px] leading-6">
          {/* Line Numbers Gutter */}
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="w-10 shrink-0 select-none overflow-hidden border-r border-slate-200 bg-slate-50/70 py-2.5 pr-2 text-right text-xs leading-6 text-slate-400"
          >
            {lines.map((_, idx) => (
              <div
                key={idx}
                className={
                  activeLine !== null && idx === activeLine
                    ? 'font-bold text-blue-700'
                    : undefined
                }
              >
                {idx + 1}
              </div>
            ))}
          </div>

          {/* Synchronized Highlight Layer + Transparent Textarea */}
          <div className="relative flex-1 overflow-hidden">
            <pre
              ref={preRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre-wrap break-words px-3.5 py-2.5 font-mono text-[13px] leading-6 text-slate-800"
              dangerouslySetInnerHTML={{ __html: highlightedHtml }}
            />
            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => {
                onChange(e.target.value);
                reportCursorLine(e.target.value);
              }}
              onClick={() => reportCursorLine()}
              onKeyUp={() => reportCursorLine()}
              onScroll={syncScroll}
              spellCheck={false}
              placeholder="Nội dung đề thi sau khi đọc file .docx sẽ hiển thị tại đây để bạn chỉnh sửa trực tiếp như Azota..."
              className="absolute inset-0 h-full w-full resize-none overflow-auto whitespace-pre-wrap break-words bg-transparent px-3.5 py-2.5 font-mono text-[13px] leading-6 text-transparent caret-slate-900 outline-none selection:bg-blue-200/60"
            />
          </div>
        </div>

        {/* Compact Footer Hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-3 py-1.5 text-[11px] text-slate-500">
          <span>{lines.length} dòng • Click câu bất kỳ để đồng bộ 2 chiều với bản xem trước</span>
          <span className="font-mono font-semibold text-emerald-700">
            *B. = Đáp án đúng • *a) = Ý đúng (không * = Sai)
          </span>
        </div>
      </div>
    );
  }
);

AzotaExamEditor.displayName = 'AzotaExamEditor';
