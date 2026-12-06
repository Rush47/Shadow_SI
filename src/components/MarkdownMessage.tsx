import React from 'react';

interface MarkdownMessageProps {
  content: string;
  className?: string;
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({ content, className = '' }) => {
  const renderCodeTokens = (text: string, keyPrefix: string) => {
    const codeParts = text.split(/(`[^`]+`)/g);
    return codeParts.map((sub, sIdx) => {
      if (sub.startsWith('`') && sub.endsWith('`') && sub.length >= 2) {
        return (
          <code
            key={`${keyPrefix}-${sIdx}`}
            className="px-1.5 py-0.5 rounded bg-slate-900/90 border border-slate-700 font-mono text-cyan-300 text-[12.5px] break-words whitespace-pre-wrap"
          >
            {sub.slice(1, -1)}
          </code>
        );
      }
      return sub;
    });
  };

  const formatInline = (text: string) => {
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return (
          <code
            key={idx}
            className="px-1.5 py-0.5 rounded bg-slate-900/90 border border-slate-700 font-mono text-cyan-300 text-[12.5px] break-words whitespace-pre-wrap"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        return (
          <strong key={idx} className="font-semibold text-slate-50">
            {renderCodeTokens(part.slice(2, -2), `b-${idx}`)}
          </strong>
        );
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length >= 3) {
        return (
          <em key={idx} className="italic text-slate-300">
            {renderCodeTokens(part.slice(1, -1), `i-${idx}`)}
          </em>
        );
      }
      return part;
    });
  };

  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeBuffer: string[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeBuffer = [];
      } else {
        inCodeBlock = false;
        elements.push(
          <pre
            key={`code-${idx}`}
            className="p-3 rounded-lg bg-[#090c14] border border-slate-700/80 font-mono text-xs text-cyan-200 overflow-x-auto leading-relaxed my-1.5"
          >
            {codeBuffer.join('\n')}
          </pre>
        );
        codeBuffer = [];
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      continue;
    }

    if (!trimmed) {
      elements.push(<div key={idx} className="h-1.5" />);
      continue;
    }

    if (trimmed.startsWith('## ')) {
      elements.push(
        <h3 key={idx} className="font-bold text-cyan-300 mt-3 mb-1 text-base">
          {formatInline(trimmed.slice(3))}
        </h3>
      );
      continue;
    }

    if (trimmed.startsWith('### ')) {
      elements.push(
        <h4 key={idx} className="font-bold text-slate-100 mt-2.5 mb-0.5 text-sm">
          {formatInline(trimmed.slice(4))}
        </h4>
      );
      continue;
    }

    const numberedMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
    if (numberedMatch) {
      elements.push(
        <div key={idx} className="flex items-start gap-2 pl-1.5">
          <span className="text-cyan-400 font-mono text-xs font-semibold mt-0.5 shrink-0">
            {numberedMatch[1]}.
          </span>
          <span>{formatInline(numberedMatch[2])}</span>
        </div>
      );
      continue;
    }

    if (trimmed.startsWith('• ') || trimmed.startsWith('- ')) {
      elements.push(
        <div key={idx} className="flex items-start gap-2 pl-2">
          <span className="text-cyan-400 mt-0.5 shrink-0">▸</span>
          <span>{formatInline(trimmed.slice(2))}</span>
        </div>
      );
      continue;
    }

    if (trimmed.startsWith('**') && trimmed.endsWith('**') && trimmed.length < 95) {
      elements.push(
        <div key={idx} className="font-bold text-cyan-300 mt-2">
          {formatInline(trimmed)}
        </div>
      );
      continue;
    }

    elements.push(<div key={idx}>{formatInline(line)}</div>);
  }

  return (
    <div className={`space-y-1.5 text-sm leading-relaxed text-slate-200 min-w-0 max-w-full break-words overflow-x-hidden ${className}`}>
      {elements}
    </div>
  );
};
