import Image from "next/image";
import { Fragment, type ReactNode } from "react";
import type { Block } from "@/lib/blog";

import { isInternalLink } from "@/lib/content";

const SAFE_HREF = /^(\/(?!\/)[^\s]*|https?:\/\/[^\s]+|mailto:[^\s]+)$/;

/** Renders **bold**, *italic* and [text](url) as React nodes (never raw HTML). */
export function renderInline(text: string): ReactNode {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={k++} className="font-semibold text-white">{m[1]}</strong>);
    else if (m[2]) out.push(<em key={k++}>{m[2]}</em>);
    else if (SAFE_HREF.test(m[4])) {
      const external = /^https?:/.test(m[4]) && !isInternalLink(m[4]);
      out.push(
        <a key={k++} href={m[4]} className="text-lime underline underline-offset-4 hover:no-underline" {...(external && { target: "_blank", rel: "noopener" })}>
          {m[3]}
        </a>,
      );
    } else out.push(m[3]);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.map((n, i) => <Fragment key={i}>{n}</Fragment>);
}

export const headingId = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

function renderBlock(b: Block, i: number) {
  switch (b.type) {
    case "h2":
      return (
        <h2 key={i} id={headingId(b.text)} className="mt-12 scroll-mt-28 text-2xl font-medium tracking-[-0.02em] text-white">
          {b.text}
        </h2>
      );
    case "h3":
      return (
        <h3 key={i} id={headingId(b.text)} className="mt-8 scroll-mt-28 text-xl font-medium text-white">
          {b.text}
        </h3>
      );
    case "ul":
      return (
        <ul key={i} className="mt-5 space-y-2.5">
          {b.items.map((it, j) => (
            <li key={j} className="flex gap-3">
              <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
              <span>{renderInline(it)}</span>
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol key={i} className="mt-5 list-decimal space-y-2.5 pl-6 marker:text-lime">
          {b.items.map((it, j) => (
            <li key={j} className="pl-1">
              {renderInline(it)}
            </li>
          ))}
        </ol>
      );
    case "quote":
      return (
        <blockquote key={i} className="mt-8 border-l-2 border-lime pl-6 text-xl leading-relaxed text-white">
          {renderInline(b.text)}
        </blockquote>
      );
    case "image":
      return (
        <figure key={i} className="mt-8">
          <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-line">
            <Image src={b.src} alt={b.alt} fill unoptimized={b.src.startsWith("http")} sizes="(min-width:768px) 720px, 100vw" className="object-cover" />
          </div>
          {b.caption && <figcaption className="mt-2 text-center text-sm text-subtle">{b.caption}</figcaption>}
        </figure>
      );
    case "table": {
      const [head, ...rest] = b.header ? b.rows : [null, ...b.rows];
      return (
        <div key={i} className="mt-8 overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-left text-[15px]">
            {head && (
              <thead className="bg-panel text-white">
                <tr>
                  {head.map((c, j) => (
                    <th key={j} className="px-4 py-3 font-medium">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {rest.map((r, j) => (
                <tr key={j} className="border-t border-line">
                  {r!.map((c, k) => (
                    <td key={k} className="px-4 py-3">
                      {renderInline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    default:
      return (
        <p key={i} className="mt-5">
          {renderInline(b.text)}
        </p>
      );
  }
}

export function BlogBody({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map(renderBlock)}</>;
}
