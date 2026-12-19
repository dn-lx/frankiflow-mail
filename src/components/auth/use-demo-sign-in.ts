"use client";

// State and logic of "sign in as" a demo user. Used by DemoAdminView.

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { DemoUser } from "@/lib/backend/types";
import { useApp } from "@/components/providers/app-provider";
import { useToast } from "@/components/ui";
import { mapAuthError } from "./helpers";

export function useDemoSignIn() {
  const { backend, t, refreshSession, online } = useApp();
  const toast = useToast();
  const router = useRouter();

  const [signInTarget, setSignInTarget] = useState<DemoUser | null>(null);
  const [signInPassword, setSignInPassword] = useState("");
  const [signingInEmail, setSigningInEmail] = useState<string | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);

  const performSignInAs = async (
    targetEmail: string,
    pwd: string,
  ): Promise<boolean> => {
    setSigningInEmail(targetEmail);
    setSignInError(null);
    try {
      const res = await backend.signIn(targetEmail, pwd);
      if (!res.ok) {
        setSignInError(mapAuthError(res.error, online, t));
        return false;
      }
      await refreshSession();
      toast({
        message: t("demoAdmin.signedInToast", { email: targetEmail }),
        tone: "success",
      });
      router.push("/mail/");
      return true;
    } catch (err: unknown) {
      const code = err instanceof Error ? err.message : String(err);
      setSignInError(mapAuthError(code, online, t));
      return false;
    } finally {
      setSigningInEmail(null);
    }
  };

  // Passwords are never cached: the dialog always asks, and opens without a stale error.
  const openSignInDialog = (u: DemoUser) => {
    setSignInError(null);
    setSignInTarget(u);
    setSignInPassword("");
  };

  const handleConfirmSignInDialog = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!signInTarget) return;
    if (!signInPassword) {
      setSignInError(t("auth.error.required"));
      return;
    }
    const ok = await performSignInAs(signInTarget.email, signInPassword);
    if (ok) {
      setSignInTarget(null);
      setSignInPassword("");
    }
  };

  return {
    signInTarget,
    setSignInTarget,
    signInPassword,
    setSignInPassword,
    signingInEmail,
    signInError,
    setSignInError,
    openSignInDialog,
    handleConfirmSignInDialog,
  };
}

export type DemoSignIn = ReturnType<typeof useDemoSignIn>;
