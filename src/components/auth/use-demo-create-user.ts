"use client";

// State and submit logic of the "create demo user" form. Used by DemoAdminView.

import { useState, type FormEvent } from "react";
import { useApp } from "@/components/providers/app-provider";
import { useToast } from "@/components/ui";
import type { DemoUsers } from "./use-demo-users";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Minimum demo password length (the demo backend's rule). */
const DEMO_MIN_PASSWORD = 8;

export function useDemoCreateUser({ setUsers, setLoadError }: DemoUsers) {
  const { backend, t } = useApp();
  const toast = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [selectedMailboxes, setSelectedMailboxes] = useState<string[]>([
    "info@frankiflow.de",
  ]);
  const [newPersonalMailbox, setNewPersonalMailbox] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const toggleMailbox = (addr: string, checked: boolean) => {
    setSelectedMailboxes((prev) => {
      if (checked) return prev.includes(addr) ? prev : [...prev, addr];
      return prev.filter((item) => item !== addr);
    });
  };

  /** Clears the text fields and the role; the mailbox choice stays. */
  const clearAccountFields = () => {
    setName("");
    setEmail("");
    setPassword("");
    setRole("member");
  };

  const resetCreateForm = () => {
    clearAccountFields();
    setSelectedMailboxes(["info@frankiflow.de"]);
    setNewPersonalMailbox(true);
    setCreateError(null);
  };

  const handleCreateUser = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreateError(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const mailboxSet = new Set<string>(
      selectedMailboxes.map((m) => m.trim().toLowerCase()).filter(Boolean),
    );
    if (newPersonalMailbox && cleanEmail) {
      mailboxSet.add(cleanEmail);
    }
    const mailboxAddresses = Array.from(mailboxSet);

    if (
      !cleanName ||
      !EMAIL_RE.test(cleanEmail) ||
      mailboxAddresses.length === 0
    ) {
      setCreateError(t("demoAdmin.errorInvalidUser"));
      return;
    }
    if (password.length < DEMO_MIN_PASSWORD) {
      setCreateError(
        t("demoAdmin.errorPasswordShort", { min: DEMO_MIN_PASSWORD }),
      );
      return;
    }

    setCreating(true);
    try {
      await backend.createDemoUser({
        name: cleanName,
        email: cleanEmail,
        password,
        role,
        mailboxAddresses,
      });
      clearAccountFields();
      toast({
        message: t("demoAdmin.createdToast", { email: cleanEmail }),
        tone: "success",
      });
      try {
        const updated = await backend.listDemoUsers();
        setUsers(updated);
      } catch {
        setLoadError(true);
      }
    } catch (err: unknown) {
      const code = err instanceof Error ? err.message : String(err);
      if (code === "demo:user-exists") {
        setCreateError(t("demoAdmin.errorUserExists"));
      } else {
        setCreateError(t("common.error"));
      }
    } finally {
      setCreating(false);
    }
  };

  return {
    name,
    setName,
    email,
    setEmail,
    password,
    setPassword,
    role,
    setRole,
    selectedMailboxes,
    toggleMailbox,
    newPersonalMailbox,
    setNewPersonalMailbox,
    creating,
    createError,
    resetCreateForm,
    handleCreateUser,
  };
}

export type DemoCreateUser = ReturnType<typeof useDemoCreateUser>;
