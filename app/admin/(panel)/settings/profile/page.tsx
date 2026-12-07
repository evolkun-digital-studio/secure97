import { Suspense } from "react";
import { PasswordForm, ProfileForm } from "@/components/admin/settings-forms";
import { Card, PageHeader } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/admin-auth";

type ProfilePageProps = { searchParams: Promise<{ welcome?: string }> };

export default function ProfilePage({ searchParams }: ProfilePageProps) {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-10 sm:px-8">
      <PageHeader title="Profile & password" />
      <Suspense fallback={<ProfileLoading />}>
        <ProfileSettings searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function ProfileLoading() {
  return (
    <div role="status" aria-label="Loading profile settings" className="space-y-6">
      <span className="sr-only">Loading profile settings…</span>
      <Card title="Profile">
        <div aria-hidden className="animate-pulse space-y-4">
          <div className="h-10 rounded-lg bg-line" />
          <div className="h-10 rounded-lg bg-line" />
          <div className="h-10 w-28 rounded-lg bg-line" />
        </div>
      </Card>
      <Card title="Change password">
        <div aria-hidden className="animate-pulse space-y-4">
          <div className="h-10 rounded-lg bg-line" />
          <div className="h-10 rounded-lg bg-line" />
          <div className="h-10 w-36 rounded-lg bg-line" />
        </div>
      </Card>
    </div>
  );
}

async function ProfileSettings({ searchParams }: ProfilePageProps) {
  const me = await requireUser();
  const { welcome } = await searchParams;

  return (
    <>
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
    </>
  );
}
