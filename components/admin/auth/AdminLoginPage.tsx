"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAdmin } from "../../../features/admin/AdminProvider";
import { adminEntry } from "@/features/admin/navigation";
import SignInPanel from "./SignInPanel";

export default function AdminLoginPage() {
  const { operationalReads, user, loading, sessionError, reload, t } = useAdmin();
  const router = useRouter();

  useEffect(() => {
    if (user) router.replace(adminEntry(!!operationalReads));
  }, [operationalReads, router, user]);

  return (
    <main className="bg-admin-surface border border-admin-line rounded-[16px] m-[0_8px_8px_0] p-8 min-h-[calc(100vh-72px)] [@media(max-width:1150px)]:p-6 [@media(max-width:900px)]:m-[0_8px_8px] [@media(max-width:900px)]:p-6.5 [@media(max-width:640px)]:m-0! [@media(max-width:640px)]:p-[24px_18px]! [@media(max-width:640px)]:border-0 [@media(max-width:640px)]:rounded-none [@media(max-width:640px)]:min-h-[calc(100vh-64px)]">
      <title>{`${t.signIn} · ClickMenu`}</title>
      {loading ? (
        <div role="status">
          <p className="text-[0.8125rem] text-admin-muted">{t.opening}</p>
        </div>
      ) : user ? null : (
        <>
          {sessionError && <p role="alert" className="text-admin-error mb-4">{sessionError}</p>}
          <SignInPanel onSignedIn={() => void reload()} />
        </>
      )}
    </main>
  );
}
