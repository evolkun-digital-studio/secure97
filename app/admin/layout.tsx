import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Admin | Secure 97",
  robots: { index: false, follow: false },
};

// Auth-gated: always rendered per request, never prerendered or instant-navigated.
export const instant = false;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin-theme min-h-dvh">
      <Suspense fallback={<div className="p-10 text-sm text-muted">Loading…</div>}>{children}</Suspense>
    </div>
  );
}
