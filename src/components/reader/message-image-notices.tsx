"use client";

// Tells the reader that remote images were blocked or a tracking pixel was removed.
// Used by MessageView.

import { useApp } from "@/components/providers/app-provider";
import { Badge, Icon } from "@/components/ui";
import styles from "./message-notices.module.css";

interface MessageImageNoticesProps {
  showBlockedBar: boolean;
  showMutedImagesNote: boolean;
  allowImagesLocal: boolean;
  hasTrackingPixel: boolean;
  onShowImages: () => void;
  onAlwaysShowImages: () => void;
}

export function MessageImageNotices({
  showBlockedBar,
  showMutedImagesNote,
  allowImagesLocal,
  hasTrackingPixel,
  onShowImages,
  onAlwaysShowImages,
}: MessageImageNoticesProps) {
  const { t } = useApp();

  let mutedNote = t("reader.trackingPixelRemoved");
  if (allowImagesLocal) {
    mutedNote = hasTrackingPixel
      ? `${t("reader.imagesShown")} · ${t("reader.trackingPixelRemoved")}`
      : t("reader.imagesShown");
  }

  return (
    <>
      {showBlockedBar && (
        <div
          className={styles.privacyBar}
          role="region"
          aria-label={t("reader.imagesBlocked")}
        >
          <span className={styles.privacyInline}>
            <Icon name="image" size={16} />
            <span className={styles.privacyLabel}>
              {t("reader.imagesBlockedShort")}
            </span>
            <span className={styles.privacyDot} aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              className={styles.privacyLink}
              onClick={onShowImages}
            >
              {t("reader.showImages")}
            </button>
            <span className={styles.privacyDot} aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              className={styles.privacyLinkMuted}
              onClick={onAlwaysShowImages}
            >
              {t("reader.alwaysShowImages")}
            </button>
            {hasTrackingPixel && (
              <Badge tone="neutral" className={styles.privacyBadge}>
                {t("reader.trackingPixelRemoved")}
              </Badge>
            )}
          </span>
        </div>
      )}

      {showMutedImagesNote && (
        <div className={styles.privacyCollapsedLine}>
          <span>{mutedNote}</span>
        </div>
      )}
    </>
  );
}
