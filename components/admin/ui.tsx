import type { PostStatus } from "@/lib/blog";

export function PageHeader({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-medium tracking-[-0.02em] text-text">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

const STATUS_STYLE: Record<PostStatus, string> = {
  published: "bg-emerald-50 text-emerald-700",
  draft: "bg-gray-100 text-gray-600",
  review: "bg-violet-50 text-violet-700",
  scheduled: "bg-sky-50 text-sky-700",
  archived: "bg-gray-100 text-gray-400",
};
const STATUS_DOT: Record<PostStatus, string> = {
  published: "bg-emerald-500",
  draft: "bg-gray-400",
  review: "bg-violet-500",
  scheduled: "bg-sky-500",
  archived: "bg-gray-300",
};
export const STATUS_LABEL: Record<PostStatus, string> = {
  published: "Published",
  draft: "Draft",
  review: "In review",
  scheduled: "Scheduled",
  archived: "Archived",
};

export function StatusBadge({ status }: { status?: PostStatus }) {
  const s = status ?? "published";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[s]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[s]}`} />
      {STATUS_LABEL[s]}
    </span>
  );
}

export function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-panel p-5 ${className}`}>
      {title && <h2 className="mb-4 text-xs uppercase tracking-wider text-subtle">{title}</h2>}
      {children}
    </section>
  );
}

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
