import { Suspense } from "react";
import { AdminSidebar } from "@/components/admin/sidebar";
import { unreadCount } from "@/lib/server/activity";
import { can, requireUser } from "@/lib/server/admin-auth";
import { listAllPosts } from "@/lib/server/blog-store";

// Every signed-in admin screen. Each page and server action also checks permissions itself.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [unread, posts] = await Promise.all([unreadCount(user.id), can(user, "articles.publish") ? listAllPosts() : Promise.resolve([])]);
  const reviewCount = posts.filter((p) => p.status === "review").length;
  return (
    <div className="lg:flex">
      <Suspense>
        <AdminSidebar user={{ name: user.name, username: user.username, role: user.role }} unread={unread} reviewCount={reviewCount} />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
