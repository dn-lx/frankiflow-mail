"use client";

// Placeholder shapes shown while a conversation is loading.
import { Skeleton } from "@/components/ui";
import "./strings";
import styles from "./thread-reader.module.css";

export function ReaderSkeleton() {
  return (
    <div className={styles.scrollBody}>
      <div className={styles.skeletonHeader}>
        <Skeleton width="65%" height={28} />
        <Skeleton width={100} height={20} />
      </div>
      <div className={styles.skeletonCard}>
        <Skeleton lines={4} height={16} />
      </div>
      <div className={styles.skeletonCard}>
        <Skeleton lines={3} height={16} />
      </div>
    </div>
  );
}
