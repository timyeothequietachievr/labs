import type { ReactNode } from "react";

function inline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={`${keyPrefix}-${index}`} className="font-bold text-charcoal">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-${index}`}>{part}</span>;
  });
}

export function CvMarkdown({ markdown }: { markdown: string }) {
  if (!markdown.trim()) {
    return <p className="text-sm text-warm-500">Nothing to show yet.</p>;
  }

  const lines = markdown.replace(/\r/g, "").split("\n");
  const nodes: ReactNode[] = [];
  let list: string[] = [];

  const flushList = () => {
    if (!list.length) return;
    const items = list;
    list = [];
    nodes.push(
      <ul key={`ul-${nodes.length}`} className="my-2 list-disc space-y-1 pl-5">
        {items.map((item, index) => (
          <li key={index} className="font-reading text-[15px] leading-relaxed text-warm-700">
            {inline(item, `li-${nodes.length}-${index}`)}
          </li>
        ))}
      </ul>,
    );
  };

  lines.forEach((line, index) => {
    if (line.startsWith("- ")) {
      list.push(line.slice(2));
      return;
    }
    flushList();
    if (!line.trim()) return;
    if (line.startsWith("# ")) {
      nodes.push(
        <h1 key={index} className="font-display text-[28px] leading-tight text-charcoal">
          {inline(line.slice(2), `h1-${index}`)}
        </h1>,
      );
      return;
    }
    if (line.startsWith("## ")) {
      nodes.push(
        <h2 key={index} className="mt-4 font-display text-xl text-ink">
          {inline(line.slice(3), `h2-${index}`)}
        </h2>,
      );
      return;
    }
    if (line.startsWith("### ")) {
      nodes.push(
        <h4 key={index} className="mt-3 text-[16px] font-bold text-charcoal">
          {inline(line.slice(4), `h3-${index}`)}
        </h4>,
      );
      return;
    }
    nodes.push(
      <p key={index} className="font-reading text-[15px] leading-relaxed text-warm-700">
        {inline(line, `p-${index}`)}
      </p>,
    );
  });
  flushList();
  return <div className="cv-markdown">{nodes}</div>;
}
