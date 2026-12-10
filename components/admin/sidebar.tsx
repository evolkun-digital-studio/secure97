"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, type ComponentType } from "react";
import {
  Activity,
  Bell,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  PenSquare,
  Search,
  Settings,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { logout } from "@/app/admin/actions";

type Item = { href: string; label: string; exact?: boolean; count?: number };
type Group = { label: string; icon: ComponentType<{ className?: string }>; href?: string; exact?: boolean; children?: Item[] };

export type SidebarUser = { name: string; username: string; role: "admin" | "editor" | "author" };

export function AdminSidebar({ user, unread, reviewCount }: { user: SidebarUser; unread: number; reviewCount: number }) {
  const path = usePathname();
  const search = useSearchParams();
  const [open, setOpen] = useState(false);

  // the article editor is full-screen
  if (/^\/admin\/articles\/[^/]+$/.test(path)) return null;

  const isEditor = user.role !== "author";
  const nav: Group[] = [
    { label: "Dashboard", icon: LayoutDashboard, href: "/admin", exact: true },
    {
      label: "Blogs & articles",
      icon: FileText,
      children: [
        { href: "/admin/articles", label: "All articles", exact: true },
        { href: "/admin/articles/new", label: "Create article" },
        isEditor ? { href: "/admin/articles?status=review", label: "Review queue", count: reviewCount } : { href: "/admin/articles?mine=1", label: "My articles" },
      ],
    },
    { label: "AI content writer", icon: Sparkles, href: "/admin/ai" },
    { label: "Media library", icon: ImageIcon, href: "/admin/media" },
    ...(isEditor
      ? [
          {
            label: "SEO management",
            icon: Search,
            children: [
              { href: "/admin/seo", label: "Overview", exact: true },
              { href: "/admin/seo/redirects", label: "Redirects" },
            ],
          },
        ]
      : []),
    ...(isEditor ? [{ label: "Activity log", icon: Activity, href: "/admin/activity" }] : []),
    {
      label: "Settings",
      icon: Settings,
      children: [
        { href: "/admin/settings/profile", label: "Profile & password" },
        { href: "/admin/settings/notifications", label: "Notifications", count: unread },
        ...(user.role === "admin" ? [{ href: "/admin/settings/ai", label: "AI & integrations" }] : []),
      ],
    },
    ...(user.role === "admin" ? [{ label: "Team & permissions", icon: Users, href: "/admin/team" }] : []),
  ];

  const isActive = (href: string, exact?: boolean) => {
    const [p, q] = href.split("?");
    if (q) return path === p && search.toString() === q;
    if (p === "/admin/articles") return path === p && !search.get("status") && !search.get("mine");
    return exact ? path === p : path === p || path.startsWith(`${p}/`);
  };
  const linkCls = (on: boolean) =>
    `flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] transition ${on ? "bg-[#e8f0fd] font-medium text-[#0b6bde]" : "text-[#3c4149] hover:bg-[#f1f2f4] hover:text-[#15181d]"}`;
  const badge = (n?: number) => (n ? <span className="ml-auto rounded-full bg-[#0b6bde] px-2 py-0.5 text-xs font-semibold text-white">{n}</span> : null);
  const bell = (
    <Link
      href="/admin/settings/notifications"
      className="relative rounded-lg p-1.5 text-[#3c4149] hover:bg-[#f1f2f4]"
      aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}
    >
      <Bell className="h-5 w-5" />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#d92d20] px-1 text-[10px] font-bold text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-[#eceef1] bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="text-[#3c4149]">
          <Menu className="h-5 w-5" />
        </button>
        <span className="font-semibold">
          Secure 97 <span className="text-[#0b6bde]">Admin</span>
        </span>
        <span className="ml-auto flex items-center gap-1">
          {bell}
          <Link href="/admin/articles/new" className="rounded-lg p-1.5 text-[#3c4149]" aria-label="New article">
            <PenSquare className="h-5 w-5" />
          </Link>
        </span>
      </header>

      {open && <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-[#eceef1] bg-white transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-6 py-5">
          <Link href="/admin" className="text-lg font-semibold text-[#15181d]">
            Secure 97 <span className="text-[#0b6bde]">Admin</span>
          </Link>
          <span className="flex items-center gap-1">
            {bell}
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="p-1.5 text-[#8a9099] lg:hidden">
              <X className="h-5 w-5" />
            </button>
          </span>
        </div>
        <div className="px-3 pb-2" onClick={() => setOpen(false)}>
          <Link href="/admin/articles/new" className="admin-btn w-full">
            <PenSquare className="h-4 w-4" /> New article
          </Link>
          {isEditor && reviewCount > 0 && (
            <Link href="/admin/articles?status=review" className="mt-2 flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-800 hover:bg-violet-100">
              <ClipboardCheck className="h-4 w-4" /> {reviewCount} waiting for review
            </Link>
          )}
        </div>

        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-3" onClick={() => setOpen(false)}>
          {nav.map((g) =>
            g.children ? (
              <div key={g.label} className="mt-4">
                <p className="flex items-center gap-3 px-3 pb-1 text-xs font-medium uppercase tracking-wider text-[#8a9099]">
                  <g.icon className="h-4 w-4" /> {g.label}
                </p>
                {g.children.map((c) => (
                  <Link key={c.href} href={c.href} className={`${linkCls(isActive(c.href, c.exact))} pl-10`}>
                    {c.label}
                    {badge(c.count)}
                  </Link>
                ))}
              </div>
            ) : (
              <Link key={g.href} href={g.href!} className={`${linkCls(isActive(g.href!, g.exact))} mt-1`}>
                <g.icon className="h-4 w-4" /> {g.label}
              </Link>
            ),
          )}
          <div className="mt-auto space-y-0.5 border-t border-[#eceef1] pt-3">
            <Link href="/admin/settings/profile" className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-[#f1f2f4]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e8f0fd] text-sm font-semibold uppercase text-[#0b6bde]">{user.name.slice(0, 1)}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-[#15181d]">{user.name}</span>
                <span className="block text-xs capitalize text-[#8a9099]">
                  {user.role} · @{user.username}
                </span>
              </span>
            </Link>
            <a href="/blog" target="_blank" rel="noreferrer" className={linkCls(false)}>
              <ExternalLink className="h-4 w-4" /> View blog
            </a>
            <form action={logout}>
              <button className={`${linkCls(false)} w-full`}>
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </form>
          </div>
        </nav>
      </aside>
    </>
  );
}
