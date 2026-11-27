import React from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

export interface ParsedImageAsset {
  id: string;
  fileName: string;
  mime: string;
  unsupported: boolean;
  isInlineMath?: boolean;
  width?: number;
  height?: number;
  dataUrl: string | null;
}

interface RichMathTextProps {
  text: string;
  images?: Record<string, ParsedImageAsset>;
  className?: string;
}

type Token =
  | { kind: 'text'; value: string }
  | { kind: 'math'; value: string; display: boolean }
  | { kind: 'image'; id: string };

const TOKEN_RE = /(\$\$[\s\S]+?\$\$|\$(?!\s)[^$\n]+?(?<!\s)\$|\[\[IMG_\d+\]\]|\[img:\$IMG_\d+\$\])/g;

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;

  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(input)) !== null) {
    if (m.index > lastIndex) {
      tokens.push({ kind: 'text', value: input.slice(lastIndex, m.index) });
    }
    const raw = m[0];
    if (raw.startsWith('$$') && raw.endsWith('$$')) {
      tokens.push({ kind: 'math', value: raw.slice(2, -2).trim(), display: true });
    } else if (raw.startsWith('$') && raw.endsWith('$')) {
      tokens.push({ kind: 'math', value: raw.slice(1, -1).trim(), display: false });
    } else if (raw.startsWith('[[') && raw.endsWith(']]')) {
      tokens.push({ kind: 'image', id: raw.slice(2, -2) });
    } else if (raw.startsWith('[img:$') && raw.endsWith('$]')) {
      tokens.push({ kind: 'image', id: raw.slice(6, -2) });
    }
    lastIndex = m.index + raw.length;
  }

  if (lastIndex < input.length) {
    tokens.push({ kind: 'text', value: input.slice(lastIndex) });
  }
  return tokens;
}

export const RichMathText: React.FC<RichMathTextProps> = ({ text, images, className = '' }) => {
  if (!text) return null;
  const tokens = tokenize(text);

  return (
    <span className={`whitespace-pre-line break-words ${className}`}>
      {tokens.map((tok, idx) => {
        if (tok.kind === 'text') {
          return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
        }
        if (tok.kind === 'math') {
          const html = katex.renderToString(tok.value, {
            displayMode: tok.display,
            throwOnError: false,
            strict: false,
          });
          return (
            <span
              key={idx}
              className={tok.display ? 'my-2 block overflow-x-auto' : 'inline-block align-middle'}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }
        const img = images?.[tok.id];
        if (!img) {
          return (
            <span
              key={idx}
              className="mx-1 inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500"
            >
              [{tok.id}]
            </span>
          );
        }
        if (img.unsupported || !img.dataUrl) {
          return (
            <span
              key={idx}
              className="mx-1 inline-flex items-center rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800"
            >
              Ảnh WMF/EMF chưa hỗ trợ ({img.fileName})
            </span>
          );
        }
        if (img.isInlineMath) {
          const displayH = img.height
            ? Math.min(Math.max(Math.round(img.height * 1.05), 18), 58)
            : 24;
          return (
            <img
              key={idx}
              src={img.dataUrl}
              alt={img.fileName}
              style={{ height: `${displayH}px` }}
              className="mx-0.5 inline-block w-auto align-middle object-contain"
            />
          );
        }
        return (
          <img
            key={idx}
            src={img.dataUrl}
            alt={img.fileName}
            className="my-2 block max-h-64 max-w-full rounded-lg border border-slate-200 bg-white object-contain p-1"
          />
        );
      })}
    </span>
  );
};
