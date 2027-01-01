"use client";

import { Button } from "@/components/ui/button";
import { sessionChanged } from "@/features/admin/auth/session-change";

import { useState } from "react";
import { ArrowRight, KeyRound } from "lucide-react";
import { Input } from "../../ui/input";
import { localizeError, useAdminCopy } from "../../../features/admin/i18n/admin-copy";

async function signIn(password: string): Promise<void> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const data = (await response.json()) as { error?: string };
  if (!response.ok) throw new Error(data.error || "");
  sessionChanged(true);
}

export default function SignInPanel({
  onSignedIn,
}: {
  onSignedIn: () => void;
}) {
  const { t } = useAdminCopy();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await signIn(password);
      onSignedIn();
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message
          ? localizeError(cause.message, t)
          : t.tryAgain,
      );
      setBusy(false);
    }
  }

  return (
    <section className="bg-admin-paper rounded-[8px] p-[22px_24px] flex justify-between items-start gap-6 flex-wrap mb-7 [@media(max-width:1150px)]:block [@media(max-width:640px)]:p-5 [@media(max-width:640px)]:mb-6">
      <div>
        <h2 className="font-serif font-normal text-[1.5rem] leading-[1.2] mb-2 tracking-[-0.4px] [@media(max-width:640px)]:text-[1.4375rem]">
          {t.signInTitle}
        </h2>
        <p className="text-[0.8125rem] text-admin-muted max-w-140">
          {t.signInIntro}
        </p>
      </div>
      <form
        className="flex-[0_0_320px] max-w-full [@media(max-width:1150px)]:mt-4.5"
        onSubmit={submit}
      >
        <label className="block text-[0.8125rem] font-medium mb-3.5">
          {t.passwordLabel}
          <Input
            className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <Button variant="unstyled"
          type="submit"
          className="w-full border border-transparent rounded-[6px] min-h-9.5 inline-flex items-center justify-center gap-2 p-[8px_14px] text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] bg-admin-ink text-admin-on-ink hover:bg-admin-ink-hover disabled:bg-admin-disabled-bg! disabled:text-admin-disabled-ink! aria-busy:opacity-70 aria-busy:cursor-progress [@media(max-width:640px)]:min-h-11"
          aria-busy={busy}
        >
          <KeyRound size={16} />
          {busy ? t.checking : t.signIn}
          <ArrowRight className="rtl:rotate-180" size={16} />
        </Button>
      </form>
      {error && (
        <p
          className="text-[0.8125rem] text-admin-error basis-full mt-3"
          role="alert"
        >
          {error}
        </p>
      )}
    </section>
  );
}
