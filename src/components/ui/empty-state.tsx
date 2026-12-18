import type { ReactNode } from 'react';
import { Icon, type IconName } from './icon';
import styles from './empty-state.module.css';

export interface EmptyStateProps {
  icon?: IconName;
  title: ReactNode;
  text?: ReactNode;
  /** e.g. a <Button>. */
  action?: ReactNode;
  /** Heading level of the title; default 2. */
  headingLevel?: 2 | 3 | 4;
  className?: string;
  /** "scene" swaps the icon for a decorative illustration (`art`) and shows `children` below the text. */
  variant?: 'default' | 'scene';
  /** Decorative illustration for the scene variant (hidden from assistive tech). */
  art?: ReactNode;
  children?: ReactNode;
}

export function EmptyState({
  icon,
  title,
  text,
  action,
  headingLevel = 2,
  className,
  variant = 'default',
  art,
  children,
}: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const;
  const scene = variant === 'scene';
  const classes = [styles.empty, scene && styles.scene, className].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      {scene && art ? (
        <div className={styles.art} aria-hidden="true">
          {art}
        </div>
      ) : (
        icon && (
          <span className={styles.icon}>
            <Icon name={icon} size={28} />
          </span>
        )
      )}
      <Heading className={styles.title}>{title}</Heading>
      {text && <p className={styles.text}>{text}</p>}
      {action && <div className={styles.action}>{action}</div>}
      {children}
    </div>
  );
}
