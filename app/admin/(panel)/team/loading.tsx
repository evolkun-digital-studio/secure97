import { PageHeader } from "@/components/admin/ui";

export default function TeamLoading() {
  return (
    <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8" aria-busy="true">
      <PageHeader title="Team & permissions" sub="Loading team members…" />
      <p role="status" className="mt-6 text-sm text-muted">
        Loading team members…
      </p>
    </main>
  );
}
