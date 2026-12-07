import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import { ACTION_LABELS, listActivity, type Activity } from "@/lib/server/activity";
import { requireUser } from "@/lib/server/admin-auth";
import { listUsers } from "@/lib/server/users";

const AREAS = [
  ["", "Everything"],
  ["article", "Articles"],
  ["media", "Media"],
  ["redirect", "Redirects"],
  ["user", "Team"],
  ["session", "Sign-ins"],
] as const;

function targetLink(a: Activity) {
  if (!a.targetTitle && !a.targetId) return null;
  const label = a.targetTitle || a.targetId;
  if (a.targetType === "article" && a.targetId) return <Link href={`/admin/articles/${a.targetId}`} className="font-medium text-text hover:text-lime">“{label}”</Link>;
  if (a.targetType === "media") return <Link href="/admin/media" className="font-medium text-text hover:text-lime">{label}</Link>;
  if (a.targetType === "user") return <span className="font-medium text-text">{label}</span>;
  return null;
}

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ user?: string; area?: string }> }) {
  await requireUser("activity.view");
  const { user = "", area = "" } = await searchParams;
  const [items, users] = await Promise.all([listActivity({ actorId: user || undefined, action: area || undefined }, 300), listUsers()]);

  // group by day
  const days = new Map<string, Activity[]>();
  for (const a of items) {
    const day = new Date(a.at).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    days.set(day, [...(days.get(day) ?? []), a]);
  }

  return (
    <main className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
      <PageHeader title="Activity log" sub="Who changed what, newest first." />
      <form className="mt-6 flex flex-wrap gap-3">
        <select name="user" defaultValue={user} className="admin-input w-auto">
          <option value="">All people</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <select name="area" defaultValue={area} className="admin-input w-auto">
          {AREAS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <button className="admin-btn-ghost">Filter</button>
      </form>

      {items.length ? (
        [...days].map(([day, list]) => (
          <section key={day} className="mt-8">
            <h2 className="text-xs font-medium uppercase tracking-wider text-subtle">{day}</h2>
            <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
              {list.map((a) => (
                <li key={a.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e8f0fd] text-xs font-semibold uppercase text-[#0b6bde]">{a.actorName.slice(0, 1)}</span>
                  <div className="min-w-0 flex-1 text-muted">
                    <span className="font-medium text-text">{a.actorName}</span> {ACTION_LABELS[a.action] ?? a.action} {targetLink(a)}
                    {a.detail && <p className="mt-0.5 truncate text-xs text-subtle">{a.detail}</p>}
                  </div>
                  <time className="shrink-0 text-xs text-subtle" dateTime={a.at}>
                    {new Date(a.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </time>
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="mt-8 rounded-2xl border border-line bg-panel p-6 text-center text-sm text-muted">No activity matches.</p>
      )}
    </main>
  );
}
