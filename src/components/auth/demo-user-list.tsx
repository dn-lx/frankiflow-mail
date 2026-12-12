"use client";

// The list of demo users with their mailboxes and "sign in as". Used by DemoAdminView.

import type { DemoUser } from "@/lib/backend/types";
import { useApp } from "@/components/providers/app-provider";
import { Avatar, Badge, Button, EmptyState, Skeleton } from "@/components/ui";
import type { DemoUsers } from "./use-demo-users";
import styles from "./demo-admin-view.module.css";

interface DemoUserListProps {
  demoUsers: DemoUsers;
  signingInEmail: string | null;
  onSignInAs: (user: DemoUser) => void;
}

export function DemoUserList({
  demoUsers,
  signingInEmail,
  onSignInAs,
}: DemoUserListProps) {
  const { session, t } = useApp();
  const { users, loading, loadError, loadUsers } = demoUsers;

  if (loading) {
    return (
      <div className={styles.skeletonList} aria-busy="true">
        <Skeleton height={64} />
        <Skeleton height={64} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={styles.errorBox} role="alert">
        <p>{t("common.error")}</p>
        <Button
          variant="secondary"
          icon="refresh"
          onClick={() => void loadUsers()}
        >
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  if (users.length === 0) {
    return (
      <EmptyState
        icon="users"
        title={t("demoAdmin.usersEmptyTitle")}
        text={t("demoAdmin.usersEmptyText")}
        headingLevel={3}
      />
    );
  }

  return (
    <ul className={styles.userList} role="list">
      {users.map((u) => {
        const isCurrent =
          session?.email.toLowerCase() === u.email.toLowerCase();
        return (
          <li key={u.email} className={styles.userRow}>
            <div className={styles.userMain}>
              <Avatar name={u.name} address={u.email} size="md" />
              <div className={styles.userMeta}>
                <div className={styles.userNameRow}>
                  <span className={styles.userName}>{u.name}</span>
                  <Badge tone="neutral" className={styles.rolePill}>
                    {t(
                      u.role === "admin"
                        ? "demoAdmin.roleAdmin"
                        : "demoAdmin.roleMember",
                    )}
                  </Badge>
                  {isCurrent && (
                    <Badge tone="success">{t("demoAdmin.activeBadge")}</Badge>
                  )}
                </div>
                <span className={styles.userEmail}>{u.email}</span>
                <div className={styles.mailboxBadges}>
                  {u.mailboxAddresses.map((addr) => (
                    <span key={addr} className={styles.mailboxAddr}>
                      {addr}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className={styles.userActions}>
              {isCurrent ? (
                <span className={styles.currentUserLabel}>
                  {t("demoAdmin.currentlySignedIn")}
                </span>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={signingInEmail === u.email}
                  onClick={() => onSignInAs(u)}
                >
                  {t("demoAdmin.signInAs")}
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
