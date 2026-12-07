import { TeamManager } from "@/components/admin/team-manager";
import { PageHeader } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/admin-auth";
import { listUsers, ROLE_INFO } from "@/lib/server/users";

export default async function TeamPage() {
  const me = await requireUser("team.manage");
  const members = await listUsers();
  return (
    <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      <PageHeader title="Team & permissions" sub={`${members.filter((m) => !m.disabled).length} active members`} />
      <TeamManager members={members} meId={me.id} roleInfo={ROLE_INFO} />
    </main>
  );
}
