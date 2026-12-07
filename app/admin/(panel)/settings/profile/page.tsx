import { PasswordForm, ProfileForm } from "@/components/admin/settings-forms";
import { Card, PageHeader } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/admin-auth";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const me = await requireUser();
  const { welcome } = await searchParams;
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-10 sm:px-8">
      <PageHeader title="Profile & password" />
      {welcome && (
        <p className="rounded-2xl border border-[#cfe0fa] bg-[#eef4ff] p-4 text-sm text-[#0b4a99]">
          Welcome! Your admin account was created from the server password. Set your name and choose a new password below, then add
          your team under <b>Team &amp; permissions</b>.
        </p>
      )}
      <Card title="Profile">
        <ProfileForm name={me.name} email={me.email} username={me.username} role={me.role} />
      </Card>
      <Card title="Change password">
        <PasswordForm />
      </Card>
    </main>
  );
}
