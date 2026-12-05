"use client";

import { Button } from "@/components/ui/button";

import { useRouter } from "next/navigation";
import { useAdmin } from "../../../features/admin/AdminProvider";

export default function AdminAccount() {
  const { user, t, signOut } = useAdmin();
  const router = useRouter();

  async function handleSignOut() {
    try {
      if (await signOut()) router.replace("/admin/menu");
    } catch (error) {
      router.replace("/admin/menu");
      throw error;
    }
  }

  return (
    <>
      <div className="pt-5 border-t border-admin-line flex items-center gap-2.5">
        <span className="bg-admin-chip rounded-full size-8 grid place-items-center text-[0.8125rem] shrink-0">
          {user?.name?.slice(0, 1).toUpperCase() || "D"}
        </span>
        <div>
          <strong className="block text-[0.8125rem] wrap-anywhere">
            {user?.name || t.demoWorkspace}
          </strong>
          <small className="block text-[0.6875rem] text-admin-muted mt-0.5">
            {user ? t.signedInAsOwner : t.exploreBeforeSignIn}
          </small>
        </div>
      </div>
      {user && (
        <Button variant="unstyled"
          type="button"
          className="border-0 bg-none p-0"
          onClick={() => void handleSignOut()}
        >
          {t.signOut}
        </Button>
      )}
    </>
  );
}
