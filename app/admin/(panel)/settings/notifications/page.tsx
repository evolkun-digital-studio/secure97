import { NotificationList, NotificationPrefsForm } from "@/components/admin/settings-forms";
import { Card, PageHeader } from "@/components/admin/ui";
import { getPreferences, listNotifications, NOTIFICATION_KINDS } from "@/lib/server/activity";
import { requireUser } from "@/lib/server/admin-auth";

export default async function NotificationsPage() {
  const me = await requireUser();
  const [items, prefs] = await Promise.all([listNotifications(me.id), getPreferences(me.id)]);
  const kinds = NOTIFICATION_KINDS.filter((k) => me.role !== "author" || k.kind !== "review_request");
  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-5 py-10 sm:px-8 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0">
        <PageHeader title="Notifications" />
        <div className="mt-6">
          <NotificationList items={items} />
        </div>
      </div>
      <Card title="Notify me about" className="h-fit lg:mt-16">
        <NotificationPrefsForm kinds={kinds} prefs={prefs.notify} />
      </Card>
    </main>
  );
}
