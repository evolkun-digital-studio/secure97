import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { authConfigured, isAdmin } from "@/lib/server/admin-auth";
import { countUsers } from "@/lib/server/users";

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  const firstRun = (await countUsers()) === 0;
  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <div className="w-full max-w-sm rounded-3xl border border-line bg-panel p-8 shadow-sm">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-lime">Secure 97</p>
        <h1 className="mt-2 text-2xl font-medium text-text">Admin sign in</h1>
        {authConfigured() ? (
          <LoginForm firstRun={firstRun} />
        ) : (
          <p className="mt-6 text-sm text-orange">
            Admin is disabled. Set <code>ADMIN_SECRET</code> (32+ characters) in the server environment.
          </p>
        )}
      </div>
    </main>
  );
}
