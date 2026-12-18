"use client";

// The main mail screen: sidebar, search bar, conversation list and reader side by
// side (fewer columns on phones). It connects these parts and decides which
// conversation is open. Used by app/mail/page.tsx.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useApp } from "@/components/providers/app-provider";
import { EmptyState } from "@/components/ui";
import { useComposer } from "@/components/composer";
import { ThreadReader } from "@/components/reader";
import {
  ThreadList,
  useThreadActions,
  useThreadList,
  type ThreadListQuery,
} from "@/components/list";
import { BottomBar } from "./bottom-bar";
import { Rail } from "./rail";
import { TopTabs } from "./top-tabs";
import { useCounts, useLayout, useListWidth, useMailMeta } from "./hooks";
import { LIST_ID, type ShellState } from "./shell-state";
import { ShortcutHelp } from "./shortcut-help";
import { Sidebar } from "./sidebar";
import { Splitter } from "./splitter";
import { TopBar } from "./top-bar";
import { useShellShortcuts } from "./use-shell-shortcuts";
import { useShellTitles } from "./use-shell-titles";
import { useSidebarDrawer } from "./use-sidebar-drawer";
import { useThreadNavigation } from "./use-thread-navigation";
import { buildSearchQuery, type MailView, type ViewPatch } from "./view";
import styles from "./app-shell.module.css";
import sidebarStyles from "./sidebar.module.css";
import "./strings";

export interface AppShellProps {
  view: MailView;
  navigate: (patch: ViewPatch, opts?: { replace?: boolean }) => void;
  hrefFor: (patch: ViewPatch) => string;
}

// Fir tree: three stacked tiers and a trunk, centred on x, base at y.
function Fir({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const w = 14 * s;
  const h = 14 * s;
  return (
    <g className={styles.fir}>
      <rect x={x - 1.2 * s} y={y - 3 * s} width={2.4 * s} height={3 * s} />
      <path
        d={`M${x} ${y - 3 * s - h * 2.1} L${x + w * 0.5} ${y - 3 * s - h * 1.2} H${x + w * 0.25} L${x + w * 0.7} ${y - 3 * s - h * 0.45} H${x + w * 0.4} L${x + w} ${y - 3 * s} H${x - w} L${x - w * 0.4} ${y - 3 * s - h * 0.45} H${x - w * 0.7} L${x - w * 0.25} ${y - 3 * s - h * 1.2} H${x - w * 0.5} Z`}
      />
    </g>
  );
}

// Decorative scene for the "no conversation selected" reader: layered Taunus
// hills, firs and a mail envelope. Colours come from the style tokens.
function SelectThreadArt() {
  return (
    <svg className={styles.scene} viewBox="0 0 320 170" focusable="false">
      <path
        className={styles.hillFar}
        d="M0 98 C30 70 62 62 96 78 C128 92 150 58 190 52 C230 46 262 70 320 60 V170 H0 Z"
      />
      <path
        className={styles.hillMid}
        d="M0 122 C40 96 78 94 118 108 C158 122 196 90 238 92 C274 94 298 106 320 100 V170 H0 Z"
      />
      <path
        className={styles.hillNear}
        d="M0 146 C46 128 92 130 140 142 C186 154 232 128 276 130 C298 131 310 136 320 138 V170 H0 Z"
      />
      <Fir x={34} y={140} s={1} />
      <Fir x={54} y={144} s={0.75} />
      <Fir x={268} y={134} s={1.1} />
      <Fir x={292} y={140} s={0.8} />
      <Fir x={246} y={138} s={0.65} />
      <g className={styles.envelope}>
        <rect x={116} y={74} width={88} height={60} rx={6} />
        <path d="M118 78 L160 108 L202 78" fill="none" />
        <path d="M118 131 L148 102 M202 131 L172 102" fill="none" />
      </g>
    </svg>
  );
}

function SelectThreadHints({ t }: { t: (key: string) => string }) {
  const hints: { keys: string[]; label: string }[] = [
    { keys: ["j", "k"], label: t("shell.hintMove") },
    { keys: ["/"], label: t("shell.hintSearch") },
    { keys: ["c"], label: t("shell.hintCompose") },
    { keys: ["?"], label: t("shell.hintAll") },
  ];
  return (
    <ul className={styles.hints} aria-label={t("shell.hintsLabel")}>
      {hints.map((h) => (
        <li key={h.label} className={styles.hint}>
          <span className={styles.hintKeys}>
            {h.keys.map((k) => (
              <kbd key={k}>{k}</kbd>
            ))}
          </span>
          <span>{h.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function AppShell({ view, navigate, hrefFor }: AppShellProps) {
  const { backend, settings, t, lang } = useApp();
  const composer = useComposer();
  const layout = useLayout();
  const isDesktop = layout === "desktop";
  const isPhone = layout === "phone";
  const pane: "right" | "bottom" | "off" = isPhone
    ? "off"
    : !isDesktop && settings.readingPane === "bottom"
      ? "right"
      : settings.readingPane;
  const reading = !!view.threadId;
  const mailboxId = view.mailbox === "all" ? undefined : view.mailbox;

  const effectiveSearch = useMemo(
    () => buildSearchQuery(view.search, view.filter),
    [view.search, view.filter],
  );
  const query = useMemo<ThreadListQuery>(
    () => ({
      mailboxId,
      folder: view.folder,
      labelId: view.labelId,
      search: effectiveSearch,
    }),
    [mailboxId, view.folder, view.labelId, effectiveSearch],
  );
  const queryKey = `${mailboxId ?? ""}|${view.folder}|${view.labelId ?? ""}|${effectiveSearch ?? ""}`;
  const meta = useMailMeta();
  const data = useThreadList(query, meta.mailboxes);
  const countsState = useCounts(mailboxId);
  const counts = countsState.counts;

  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const [activeId, setActiveId] = useState<string | undefined>(view.threadId);
  const [helpOpen, setHelpOpen] = useState(false);
  const [listWidth, setListWidth] = useListWidth();
  const [dragging, setDragging] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const order = useMemo(() => data.threads.map((th) => th.id), [data.threads]);

  useEffect(() => {
    setSelection(new Set());
    setActiveId(sRef.current.view.threadId);
  }, [queryKey]);

  useEffect(() => {
    if (view.threadId) setActiveId(view.threadId);
  }, [view.threadId]);

  // River mist keeps the static sidebar on desktop; the other styles use a rail or
  // top tabs there and open the full sidebar as a drawer ("More").
  const navKind: "rail" | "tabs" | "none" =
    !isDesktop || settings.style === "mist"
      ? "none"
      : settings.style === "evening"
        ? "tabs"
        : "rail";
  const drawerMode = !isDesktop || navKind !== "none";
  const {
    drawerOpen,
    setDrawerOpen,
    drawerRef,
    menuButtonRef,
    foldersButtonRef,
    closeDrawer,
    onDrawerKeyDown,
  } = useSidebarDrawer(!drawerMode);

  // Latest values for stable callbacks and the global key handler.
  const reloadCounts = countsState.reload;
  const s: ShellState = {
    view,
    navigate,
    order,
    activeId,
    selection,
    isPhone,
    data,
    reading,
    drawerOpen,
    reloadCounts,
  };
  const sRef = useRef(s);
  sRef.current = s;

  const composerRef = useRef(composer);
  composerRef.current = composer;
  const { onRemoved, openThread, backToList, navigateThread, onReaderRemoved } =
    useThreadNavigation({
      stateRef: sRef,
      composerRef,
      setActiveId,
    });

  const actions = useThreadActions({
    data,
    folder: view.folder,
    labelId: view.labelId,
    labels: meta.labels,
    onRemoved,
    onCountsDelta: countsState.adjust,
    onWritten: countsState.reload,
  });

  // Every confirmed send changes the Drafts / Sent / Scheduled counts: reload them at once.
  const onComposerSent = composer.onSent;
  useEffect(() => onComposerSent(reloadCounts), [onComposerSent, reloadCounts]);
  const compose = useCallback(() => {
    composerRef.current.open({ mode: "new", mailboxId });
  }, [mailboxId]);

  const focusSearch = useCallback(() => {
    const cur = sRef.current;
    if (cur.isPhone && cur.view.threadId) {
      cur.navigate({ threadId: null }, { replace: true });
      window.setTimeout(() => searchRef.current?.focus(), 60);
      return;
    }
    searchRef.current?.focus();
    searchRef.current?.select();
  }, []);

  const openHelp = useCallback(() => setHelpOpen(true), []);
  useShellShortcuts(sRef, {
    mode: backend.mode,
    actions,
    backToList,
    compose,
    focusSearch,
    navigateThread,
    openThread,
    setActiveId,
    setSelection,
    openHelp,
  });

  const inboxUnread = counts.inbox ?? 0;
  const { listTitle, listSubtitle } = useShellTitles({
    view,
    labels: meta.labels,
    mailboxes: meta.mailboxes,
    mailboxId,
    isPhone,
    inboxUnread,
  });

  const onSearch = useCallback((q: string) => {
    sRef.current.navigate({ search: q || null }, { replace: true });
  }, []);

  const listVisible = !(reading && pane === "off");
  const readerVisible = reading || pane !== "off";
  const showTopBar = !(isPhone && reading);

  const shellStyle = { "--list-w": `${listWidth}px` } as CSSProperties;

  return (
    <div
      className={[styles.shell, dragging && styles.dragging]
        .filter(Boolean)
        .join(" ")}
      data-layout={layout}
      data-pane={pane}
      data-reading={reading ? "true" : "false"}
      data-nav={navKind}
      style={shellStyle}
    >
      <a
        href={`#${LIST_ID}`}
        className={styles.skip}
        inert={drawerMode && drawerOpen}
      >
        {t("shell.skipToList")}
      </a>

      {/* Landmark: complementary on desktop, a modal dialog while it is the drawer. */}
      {navKind === "rail" && (
        <Rail
          view={view}
          counts={counts}
          hrefFor={hrefFor}
          onCompose={compose}
          onOpenMenu={() => setDrawerOpen(true)}
          menuOpen={drawerOpen}
          menuButtonRef={menuButtonRef}
          inert={drawerOpen}
        />
      )}

      <aside
        id="mail-sidebar"
        ref={drawerRef}
        className={[
          sidebarStyles.sidebarWrap,
          drawerMode && sidebarStyles.drawer,
          drawerMode && drawerOpen && sidebarStyles.drawerOpen,
        ]
          .filter(Boolean)
          .join(" ")}
        inert={drawerMode && !drawerOpen}
        onKeyDown={onDrawerKeyDown}
        aria-label={t("shell.nav")}
        {...(drawerMode ? { role: "dialog", "aria-modal": drawerOpen } : {})}
      >
        <Sidebar
          view={view}
          mailboxes={meta.mailboxes}
          labels={meta.labels}
          counts={counts}
          metaError={meta.error}
          onRetryMeta={meta.reload}
          hrefFor={hrefFor}
          onNavigate={(patch) => navigate(patch)}
          onCompose={compose}
          onClose={drawerMode ? closeDrawer : undefined}
        />
      </aside>
      {drawerMode && drawerOpen && (
        <div
          className={sidebarStyles.scrim}
          aria-hidden="true"
          onClick={closeDrawer}
        />
      )}

      <main className={styles.main} inert={drawerMode && drawerOpen}>
        {navKind === "tabs" && (
          <TopTabs
            view={view}
            counts={counts}
            hrefFor={hrefFor}
            onCompose={compose}
            onOpenMenu={() => setDrawerOpen(true)}
            menuOpen={drawerOpen}
            menuButtonRef={menuButtonRef}
            inert={false}
          />
        )}
        {showTopBar && (
          <TopBar
            query={view.search ?? ""}
            onSearch={onSearch}
            inputRef={searchRef}
            showMenuButton={drawerMode && !isPhone && navKind === "none"}
            menuOpen={drawerOpen}
            onOpenMenu={() => setDrawerOpen(true)}
            menuButtonRef={menuButtonRef}
            onHelp={() => setHelpOpen(true)}
            onCompose={
              drawerMode && !isPhone && navKind === "none" ? compose : undefined
            }
            hideDemo={drawerMode && drawerOpen}
          />
        )}
        <div className={styles.panes}>
          <div
            className={[styles.listPane, !listVisible && styles.offscreen]
              .filter(Boolean)
              .join(" ")}
            inert={!listVisible}
          >
            <ThreadList
              id={LIST_ID}
              data={data}
              actions={actions}
              folder={view.folder}
              labelId={view.labelId}
              search={view.search}
              filter={view.filter}
              title={listTitle}
              subtitle={listSubtitle}
              labels={meta.labels}
              labelHrefFor={(id) =>
                hrefFor({
                  folder: id ? "all" : "inbox",
                  labelId: id,
                  search: null,
                  threadId: null,
                })
              }
              ownMailboxes={meta.mailboxes}
              openId={view.threadId}
              activeId={activeId}
              onActiveChange={setActiveId}
              selection={selection}
              onSelectionChange={setSelection}
              onOpen={openThread}
              hrefFor={(id) => hrefFor({ threadId: id })}
              onClearSearch={() => onSearch("")}
              onFilterChange={(next) => navigate({ filter: next ?? null })}
              onClearFilter={() => navigate({ filter: null })}
            />
          </div>
          {pane === "right" && (
            <Splitter
              width={listWidth}
              onChange={setListWidth}
              onDragging={setDragging}
              label={t("shell.resizeList")}
            />
          )}
          {readerVisible && (
            <div className={styles.readerPane}>
              {view.threadId ? (
                <ThreadReader
                  key={view.threadId}
                  threadId={view.threadId}
                  mailboxId={mailboxId}
                  onBack={backToList}
                  onNavigate={navigateThread}
                  onRemoved={onReaderRemoved}
                />
              ) : (
                <div className={styles.placeholder}>
                  <EmptyState
                    variant="scene"
                    art={<SelectThreadArt />}
                    icon="inbox"
                    title={t("shell.selectThread")}
                    text={t("shell.selectThreadText")}
                  >
                    {isDesktop && <SelectThreadHints t={t} />}
                  </EmptyState>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {isPhone && !reading && (
        <BottomBar
          view={view}
          hrefFor={hrefFor}
          inboxUnread={inboxUnread}
          inert={drawerMode && drawerOpen}
          onSearch={focusSearch}
          onCompose={compose}
          drawerOpen={drawerOpen}
          onOpenFolders={() => setDrawerOpen(true)}
          foldersButtonRef={foldersButtonRef}
        />
      )}

      <ShortcutHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
