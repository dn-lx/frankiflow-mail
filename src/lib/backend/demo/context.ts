// Shared plumbing of the demo backend: saving changes one at a time, the signed-in user,
// and the fake clock that wakes snoozed mail.
import { abortableDelay, throwIfAborted } from "../../ai.ts";
import { createSeedState } from "./seed.ts";
import { loadState, saveState, type DemoState } from "./store.ts";
import { deliverToLocalMailboxes } from "./delivery.ts";

export function createDemoContext({
  skipLatency,
  listeners,
  store,
}: {
  skipLatency: boolean;
  listeners: Set<() => void>;
  store: Storage;
}) {
  let chain: Promise<void> = Promise.resolve();

  // Runs changes one after another, so two quick actions cannot overwrite each other's save.
  function mutate<T>(fn: () => Promise<T>): Promise<T> {
    const next = chain.then(fn, fn);
    chain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async function maybeDelay(): Promise<void> {
    if (skipLatency) return;
    const ms = 40 + Math.floor(Math.random() * 81);
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  }

  function notify(): void {
    for (const listener of Array.from(listeners)) {
      try {
        listener();
      } catch {
        /* One consumer must not break the other subscriptions. */
      }
    }
  }

  async function aiDelay(ms: number, signal?: AbortSignal): Promise<void> {
    throwIfAborted(signal);
    if (skipLatency) return;
    await abortableDelay(ms, signal);
  }

  // There is no server clock in the demo: wake snoozed mail and "send" scheduled mail
  // whenever the data is read.
  function processDueTimers(state: DemoState): boolean {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let changed = false;

    for (const msg of state.messages) {
      if (
        msg.folder === "snoozed" &&
        msg.snoozedUntil &&
        Date.parse(msg.snoozedUntil) <= nowMs
      ) {
        msg.folder = "inbox";
        delete msg.snoozedUntil;
        msg.updatedAt = nowIso;
        changed = true;
      } else if (
        msg.folder === "scheduled" &&
        msg.scheduledAt &&
        Date.parse(msg.scheduledAt) <= nowMs
      ) {
        const sentTime = msg.scheduledAt;
        msg.folder = "sent";
        msg.direction = "outbound";
        msg.sentAt = sentTime;
        delete msg.scheduledAt;
        msg.updatedAt = nowIso;
        deliverToLocalMailboxes(state, msg, sentTime);
        changed = true;
      }
    }

    return changed;
  }

  async function ensureStateUnlocked(): Promise<DemoState> {
    let state = loadState(store);
    if (!state) {
      state = await createSeedState();
      saveState(store, state);
    }
    if (processDueTimers(state)) {
      saveState(store, state);
      notify();
    }
    return state;
  }

  function ensureState(): Promise<DemoState> {
    return mutate(() => ensureStateUnlocked());
  }

  return {
    ensureState,
    maybeDelay,
    mutate,
    ensureStateUnlocked,
    notify,
    aiDelay,
  };
}
