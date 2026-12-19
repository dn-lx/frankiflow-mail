"use client";

// The draggable line that changes the width of the conversation list. Used by
// AppShell.

import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { LIST_MAX, LIST_MIN } from "./hooks";
import { LIST_ID } from "./shell-state";
import styles from "./app-shell.module.css";

const KEY_STEP = 16;

interface SplitterProps {
  width: number;
  onChange: (w: number) => void;
  onDragging: (d: boolean) => void;
  label: string;
}

export function Splitter({
  width,
  onChange,
  onDragging,
  label,
}: SplitterProps) {
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    const startX = e.clientX;
    const startW = width;
    el.setPointerCapture(e.pointerId);
    onDragging(true);
    const move = (ev: PointerEvent) => onChange(startW + ev.clientX - startX);
    const up = () => {
      onDragging(false);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === "ArrowLeft") next = width - KEY_STEP;
    else if (e.key === "ArrowRight") next = width + KEY_STEP;
    else if (e.key === "Home") next = LIST_MIN;
    else if (e.key === "End") next = LIST_MAX;
    if (next !== null) {
      e.preventDefault();
      onChange(next);
    }
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-controls={LIST_ID}
      aria-valuenow={width}
      aria-valuemin={LIST_MIN}
      aria-valuemax={LIST_MAX}
      tabIndex={0}
      className={styles.splitter}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={() => onChange(380)}
    />
  );
}
