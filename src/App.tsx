import { invoke } from "@tauri-apps/api/core";
import { playDesktopAction } from "./sounds";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AddToGroupModal } from "./components/AddToGroupModal";
import { BulkAddToGroupModal } from "./components/BulkAddToGroupModal";
import { CoverPickModal } from "./components/CoverPickModal";
import { FlyCover, type FlyOrigin } from "./components/FlyCover";
import { GameDetail } from "./components/GameDetail";
import { GameGrid } from "./components/GameGrid";
import { GroupAddModal } from "./components/GroupAddModal";
import { GroupNameModal } from "./components/GroupNameModal";
import { LibraryFilters } from "./components/LibraryFilters";
import { Titlebar, WindowClose } from "./components/Titlebar";
import { StartupIntro } from "./components/StartupIntro";
import { RandomPickModal } from "./components/RandomPickModal";
import { filterLibrary } from "./library";
import { gameBusy, MINECRAFT_ID, type LaunchStatus } from "./types";
import { CustomSelect } from "./components/CustomSelect";
import { MergeModal } from "./components/MergeModal";
import { SettingsModal } from "./components/SettingsModal";
import { StatsPage } from "./components/StatsPage";
import { SystemPage } from "./components/SystemPage";
import { UpdateChecker } from "./components/UpdateChecker";
import { isTypingTarget } from "./hooks/useGamepad";
import { useLibraryOverview } from "./hooks/useLibraryOverview";
import {
  AppSettings,
  AppearancePrefs,
  applyAppearance,
  appearanceFromSettings,
  buildDefaultLibraryOrder,
  CoverChoiceGroup,
  coverSrc,
  DEFAULT_THEME,
  DuplicateGroup,
  Game,
  GameGroup,
  gameOrderKey,
  groupOrderKey,
  formatPlaytime,
  isSortMode,
  LibraryFilter,
  LibraryStats,
  localCoverUrl,
  asLibraryGame,
  MainView,
  parseLibraryOrder,
  reconcileLibraryOrder,
  SORT_OPTIONS,
  SortMode,
  STORE_FILTER_OPTIONS,
  type ThemeId,
} from "./types";
import "./styles/theme.css";
import "./styles/App.css";
import "./styles/Console.css";

const loadBigPicture = () =>
  import("./components/BigPicture").then((m) => ({ default: m.BigPicture }));
const BigPicture = lazy(loadBigPicture);

const COVER_PICK_KEY = "intelgen.coverPickDismissed";

type GroupMove = {
  gameId: string;
  fromGroup: string | null;
  toGroup: string | null;
  position?: number | null;
};

type CoverUpdatedPayload = {
  id: string;
  coverPath: string;
  steamAppId: string | null;
  coverUrl: string | null;
  genre: string | null;
  logoPath: string | null;
  coverSource: string | null;
};

function coverPickSignature(group: CoverChoiceGroup): string {
  return [...group.paths]
    .map((p) => p.replace(/\\/g, "/").toLowerCase())
    .sort()
    .join("\n");
}

function loadCoverPickDismissed(): Record<string, string> {
  try {
    const raw = localStorage.getItem(COVER_PICK_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function rememberCoverPick(group: CoverChoiceGroup) {
  const map = loadCoverPickDismissed();
  map[group.gameId] = coverPickSignature(group);
  localStorage.setItem(COVER_PICK_KEY, JSON.stringify(map));
}

function filterCoverPickQueue(groups: CoverChoiceGroup[]): CoverChoiceGroup[] {
  const dismissed = loadCoverPickDismissed();
  return groups.filter((g) => g.paths.length >= 2 && dismissed[g.gameId] !== coverPickSignature(g));
}

function App() {
  const [introTheme, setIntroTheme] = useState<ThemeId | "pending" | null>(() =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? null : "pending"
  );
  const finishIntro = useCallback(() => setIntroTheme(null), []);
  const [libraryGames, setGames] = useState<Game[]>([]);
  const [launchStates, setLaunchStates] = useState<Record<string, LaunchStatus>>({});
  const games = useMemo<Game[]>(() => libraryGames.map(game => ({ ...game, launchStatus: launchStates[game.id] })), [libraryGames, launchStates]);
  const [storeFilter, setStoreFilter] = useState<LibraryFilter>("all");
  const [randomOpen, setRandomOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [query, setQuery] = useState("");
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>("all");
  const [sortBy, setSortBy] = useState<SortMode>("name");
  const [toast, setToast] = useState<{
    text: string;
    error?: boolean;
    undo?: () => void;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>({
    steamGridDbApiKey: null,
    sortBy: "name",
    theme: DEFAULT_THEME,
    uiScale: 100,
    cardScale: 1,
    libraryOrder: null,
    showTitles: true,
    showStoreLabels: true,
    gridDensity: "normal",
    coverCorners: "soft",
    coverShape: "portrait",
    reduceMotion: false,
    startWithWindows: false,
    closeToTray: false,
    startInBackground: false,
    hideOnGameLaunch: false,
    twitchClientId: null,
    twitchClientSecret: null,
  });
  const [stats, setStats] = useState<LibraryStats>({
    total: 0,
    favorites: 0,
    missing: 0,
    totalPlaytimeMinutes: 0,
  });
  const [coverMap, setCoverMap] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [groups, setGroups] = useState<GameGroup[]>([]);
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const [libraryOrder, setLibraryOrder] = useState<string[]>([]);
  const [addToGroupTarget, setAddToGroupTarget] = useState<GameGroup | null>(null);
  const [addGameToGroupTarget, setAddGameToGroupTarget] = useState<Game | null>(null);
  const [groupNameModal, setGroupNameModal] = useState<
    null | { mode: "create" } | { mode: "rename"; group: GameGroup }
  >(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkAddOpen, setBulkAddOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [focusRows, setFocusRows] = useState<string[][]>([]);
  const focusables = useMemo(() => focusRows.flat(), [focusRows]);
  const [navActive, setNavActive] = useState(false);
  const [mainView, setMainView] = useState<MainView>("library");
  const [storeFlyout, setStoreFlyout] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [dupGroups, setDupGroups] = useState<DuplicateGroup[]>([]);
  const [coverPickQueue, setCoverPickQueue] = useState<CoverChoiceGroup[]>([]);
  const [fly, setFly] = useState<FlyOrigin | null>(null);
  const [flyDone, setFlyDone] = useState(true);
  const flyTimer = useRef<number>(0);
  const libraryScrollRef = useRef(0);
  const [bigPicture, setBigPicture] = useState(false);
  const [enteringBp, setEnteringBp] = useState(false);
  const toastTimer = useRef<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const focusKeyRef = useRef<string | null>(null);
  const focusablesRef = useRef<string[]>([]);
  const navActiveRef = useRef(false);
  focusKeyRef.current = focusKey;
  focusablesRef.current = focusables;
  navActiveRef.current = navActive;

  const showHidden = libraryFilter === "hidden";

  const showToast = useCallback((text: string, error = false, undo?: () => void) => {
    setToast({ text, error, undo });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? 6500 : 3200);
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      const s = await invoke<LibraryStats>("library_stats");
      setStats(s);
    } catch {
      /* ignore */
    }
  }, []);

  const appliedScale = useRef<number | null>(null);
  const previewAppearance = useCallback((prefs: AppearancePrefs) => {
    applyAppearance(prefs);
    if (appliedScale.current === prefs.uiScale) return;
    appliedScale.current = prefs.uiScale;
    // Native zoom keeps popups, hit testing and viewport breakpoints in sync.
    void getCurrentWebview().setZoom(prefs.uiScale / 100).catch(() => {
      appliedScale.current = null;
      showToast("Could not apply UI scale", true);
    });
  }, [showToast]);

  const applySettingsAppearance = useCallback((s: AppSettings) => {
    previewAppearance(appearanceFromSettings(s));
  }, [previewAppearance]);

  const refreshGroups = useCallback(async () => {
    try {
      const list = await invoke<GameGroup[]>("list_groups");
      setGroups(list);
    } catch {
      /* ignore */
    }
  }, []);

  const loadCoverPickQueue = useCallback(async () => {
    try {
      const groups = await invoke<CoverChoiceGroup[]>("list_cover_choice_groups");
      const incoming = filterCoverPickQueue(groups);
      setCoverPickQueue((prev) => {
        if (prev.length === 0) return incoming;
        const have = new Set(prev.map((g) => g.gameId));
        return [...prev, ...incoming.filter((g) => !have.has(g.gameId))];
      });
    } catch {
      /* ignore */
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const s = await invoke<AppSettings>("get_settings");
      setSettings(s);
      if (isSortMode(s.sortBy)) setSortBy(s.sortBy);
      applySettingsAppearance(s);
      setIntroTheme(current => {
        if (current !== "pending") return current;
        if (s.playStartupIntro === false || s.reduceMotion) return null;
        return appearanceFromSettings(s).theme;
      });

      let list = await invoke<Game[]>("list_games");
      setGames(list.map(asLibraryGame));
      const groupList = await invoke<GameGroup[]>("list_groups");
      setGroups(groupList);
      const savedOrder = parseLibraryOrder(s.libraryOrder);
      setLibraryOrder(
        reconcileLibraryOrder(
          savedOrder.length ? savedOrder : buildDefaultLibraryOrder(list, groupList),
          list,
          groupList,
        ),
      );

      if (list.length === 0) {
        setScanning(true);
        list = await invoke<Game[]>("rescan_library");
        setGames(list.map(asLibraryGame));
        setScanning(false);
      }
      await refreshStats();

      invoke("fetch_covers", { ids: null }).catch(() => undefined);
      void loadCoverPickQueue();
    } catch (e) {
      setIntroTheme(current => current === "pending" ? null : current);
      showToast(String(e), true);
    } finally {
      setLoading(false);
      setScanning(false);
    }
  }, [applySettingsAppearance, loadCoverPickQueue, refreshStats, showToast]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (selectedId || mainView !== "library") return;
    const main = document.querySelector(".main");
    if (!main) return;
    const onScroll = () => {
      libraryScrollRef.current = (main as HTMLElement).scrollTop;
    };
    main.addEventListener("scroll", onScroll, { passive: true });
    return () => main.removeEventListener("scroll", onScroll);
  }, [selectedId, mainView]);

  useEffect(() => {
    const main = document.querySelector(".main") as HTMLElement | null;
    if (!main) return;
    if (selectedId) {
      main.scrollTop = 0;
      return;
    }
    if (mainView !== "library") return;
    const y = libraryScrollRef.current;
    const restore = () => {
      main.scrollTop = y;
    };
    restore();
    const raf = requestAnimationFrame(() => {
      restore();
      requestAnimationFrame(restore);
    });
    const t = window.setTimeout(restore, 80);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [selectedId, mainView]);

  useEffect(() => {
    let cancelled = false;
    let unlistenCover: (() => void) | undefined;
    let unlistenDone: (() => void) | undefined;
    const pending = new Map<string, CoverUpdatedPayload>();
    let raf = 0;

    const flush = () => {
      raf = 0;
      if (pending.size === 0) return;
      const batch = [...pending.values()];
      pending.clear();
      setGames((prev) => {
        const byId = new Map(batch.map((p) => [p.id, p]));
        return prev.map((g) => {
          const p = byId.get(g.id);
          if (!p) return g;
          return {
            ...g,
            coverPath: p.coverPath || g.coverPath,
            steamAppId: p.steamAppId ?? g.steamAppId,
            coverUrl: p.coverUrl ?? g.coverUrl,
            genre: p.genre ?? g.genre,
            logoPath: p.logoPath ?? g.logoPath,
            coverSource: p.coverSource ?? g.coverSource,
          };
        });
      });
      setCoverMap((m) => {
        const next = { ...m };
        for (const p of batch) {
          if (!p.coverPath) continue;
          const url = localCoverUrl(p.coverPath);
          if (url) next[p.id] = url;
        }
        return next;
      });
    };

    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlistenCover = await listen<CoverUpdatedPayload>("cover-updated", (event) => {
        pending.set(event.payload.id, event.payload);
        if (!raf) raf = window.requestAnimationFrame(flush);
      });
      unlistenDone = await listen("covers-done", () => {
        if (!cancelled) void loadCoverPickQueue();
      });
    })();
    return () => {
      cancelled = true;
      if (raf) window.cancelAnimationFrame(raf);
      flush();
      unlistenCover?.();
      unlistenDone?.();
    };
  }, [loadCoverPickQueue]);

  const hiddenBoot = useRef(true);
  useEffect(() => {
    if (hiddenBoot.current) {
      hiddenBoot.current = false;
      if (!showHidden) return;
    }
    let cancelled = false;
    (async () => {
      try {
        if (showHidden) {
          const hidden = await invoke<Game[]>("list_hidden_games");
          if (!cancelled) setGames(hidden.map(asLibraryGame));
        } else {
          const list = await invoke<Game[]>("list_games");
          if (!cancelled) setGames(list.map(asLibraryGame));
        }
      } catch (e) {
        showToast(String(e), true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showHidden, showToast]);

  const selectedGame = useMemo(
    () => games.find((g) => g.id === selectedId) ?? null,
    [games, selectedId],
  );

  const filtered = useMemo(() => {
    let list = filterLibrary(games, query, libraryFilter, storeFilter);

    list = [...list].sort((a, b) => {
      if (sortBy === "custom") {
        const ai = libraryOrder.indexOf(gameOrderKey(a.id));
        const bi = libraryOrder.indexOf(gameOrderKey(b.id));
        const av = ai < 0 ? Number.MAX_SAFE_INTEGER : ai;
        const bv = bi < 0 ? Number.MAX_SAFE_INTEGER : bi;
        return av - bv || a.name.localeCompare(b.name);
      }
      if (sortBy === "favorites") {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === "missing") {
        if (a.missing !== b.missing) return a.missing ? -1 : 1;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === "playtime") {
        return b.playtimeMinutes - a.playtimeMinutes || a.name.localeCompare(b.name);
      }
      if (sortBy === "recent") {
        const at = a.lastPlayedAt ? Date.parse(a.lastPlayedAt) : 0;
        const bt = b.lastPlayedAt ? Date.parse(b.lastPlayedAt) : 0;
        return bt - at || a.name.localeCompare(b.name);
      }
      if (sortBy === "added") {
        return Date.parse(b.dateAdded) - Date.parse(a.dateAdded) || a.name.localeCompare(b.name);
      }
      if (sortBy === "nameDesc") {
        return b.name.localeCompare(a.name);
      }
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [games, query, libraryFilter, storeFilter, sortBy, libraryOrder]);

  const displayedOrder = useMemo(
    () => sortBy === "custom" ? libraryOrder : buildDefaultLibraryOrder(filtered, groups),
    [sortBy, libraryOrder, filtered, groups],
  );

  // Keep library order in sync when games/groups change
  useEffect(() => {
    setLibraryOrder((prev) => reconcileLibraryOrder(prev, games, groups));
  }, [games, groups]);

  const persistLibraryOrder = useCallback(
    (nextOrder: string[], forceCustom = false, orderGroups = groups) => {
      const reconciled = reconcileLibraryOrder(nextOrder, games, orderGroups);
      setLibraryOrder(reconciled);
      const nextSort: SortMode = forceCustom ? "custom" : sortBy;
      if (forceCustom) setSortBy("custom");
      const changes = { sortBy: nextSort, libraryOrder: JSON.stringify(reconciled) };
      setSettings(previous => ({ ...previous, ...changes }));
      void invoke("save_library_view", { changes }).catch(error => showToast(String(error), true));
    },
    [games, groups, sortBy, showToast],
  );

  /** Snapshot visible order so switching to Custom doesn't reshuffle games. */
  const captureCurrentOrder = useCallback(
    (extraGroup?: GameGroup | null) => {
      if (sortBy === "custom") {
        const next = [...libraryOrder];
        if (extraGroup) {
          const key = groupOrderKey(extraGroup.id);
          if (!next.includes(key)) next.unshift(key);
        }
        return next;
      }

      const grouped = new Set(groups.flatMap((g) => g.gameIds));
      const groupKeys = [...groups]
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
        .map((g) => groupOrderKey(g.id));
      if (extraGroup) {
        const key = groupOrderKey(extraGroup.id);
        if (!groupKeys.includes(key)) groupKeys.unshift(key);
      }
      const gameKeys = filtered
        .filter((g) => !grouped.has(g.id))
        .map((g) => gameOrderKey(g.id));
      return [...groupKeys, ...gameKeys];
    },
    [sortBy, libraryOrder, groups, filtered],
  );

  const libraryOrderRef = useRef(libraryOrder);
  const groupsRef = useRef(groups);
  const persistOrderRef = useRef(persistLibraryOrder);
  libraryOrderRef.current = libraryOrder;
  groupsRef.current = groups;
  persistOrderRef.current = persistLibraryOrder;

  async function promptDuplicates() {
    try {
      const groups = await invoke<DuplicateGroup[]>("suggest_duplicates");
      if (groups.length === 0) return;
      setDupGroups(groups);
      setMergeOpen(true);
    } catch {
      /* ignore */
    }
  }

  async function handleRescan() {
    setScanning(true);
    try {
      const list = await invoke<Game[]>("rescan_library");
      setGames(list.map(asLibraryGame));
      await refreshStats();
      showToast(`Library updated · ${list.length} games`);
      invoke("fetch_covers", { ids: null }).catch(() => undefined);
      await promptDuplicates();
      void loadCoverPickQueue();
    } catch (e) {
      showToast(String(e), true);
    } finally {
      setScanning(false);
    }
  }

  function skipCoverPick() {
    const group = coverPickQueue[0];
    if (group) rememberCoverPick(group);
    setCoverPickQueue((prev) => prev.slice(1));
  }

  async function handleCoverPick(path: string) {
    const group = coverPickQueue[0];
    if (!group) return;
    try {
      const updated = await invoke<Game>("choose_cover", { id: group.gameId, path });
      setGames((prev) => prev.map((g) => (g.id === updated.id ? asLibraryGame({ ...g, ...updated }) : g)));
      if (updated.coverPath) {
        const url = localCoverUrl(updated.coverPath, true);
        if (url) setCoverMap((m) => ({ ...m, [updated.id]: url }));
      }
      rememberCoverPick(group);
      setCoverPickQueue((prev) => prev.slice(1));
    } catch (e) {
      showToast(String(e), true);
    }
  }

  const addManualFromPath = useCallback(
    async (path: string, groupId?: string | null) => {
      const game = await invoke<Game>("add_manual_game", { path });
      setGames((prev) => {
        const rest = prev.filter((g) => g.id !== game.id);
        return [...rest, asLibraryGame(game)].sort((a, b) => a.name.localeCompare(b.name));
      });

      const order = libraryOrderRef.current.filter((k) => k !== gameOrderKey(game.id));
      const group = groupId ? groupsRef.current.find((g) => g.id === groupId) : null;

      if (group) {
        await invoke<GameGroup>("add_game_to_group", {
          groupId: group.id,
          gameId: game.id,
        });
        await refreshGroups();
        persistOrderRef.current(order, true);
        showToast(`Added ${game.name} to "${group.name}"`);
      } else {
        persistOrderRef.current([...order, gameOrderKey(game.id)], true);
        showToast(`Added ${game.name} (saved permanently)`);
      }

      await refreshStats();
      setSelectedId(game.id);
      invoke("fetch_covers", { ids: [game.id] }).catch(() => undefined);
      return game;
    },
    [refreshGroups, refreshStats, showToast],
  );

  async function handleAddManual() {
    try {
      const selected = await open({
        multiple: false,
        directory: false,
        filters: [{ name: "Executable", extensions: ["exe"] }],
      });
      if (!selected || typeof selected !== "string") return;
      await addManualFromPath(selected);
    } catch (e) {
      showToast(String(e), true);
    }
  }

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      try {
        const webview = getCurrentWebview();
        unlisten = await webview.onDragDropEvent(async (event) => {
          if (event.payload.type !== "drop") return;
          const paths = event.payload.paths.filter((p) =>
            p.toLowerCase().endsWith(".exe"),
          );
          if (paths.length === 0) {
            showToast("Drop a .exe file to add a game", true);
            return;
          }

          let groupId: string | null = null;
          try {
            const factor = window.devicePixelRatio;
            const { x, y } = event.payload.position;
            const el = document.elementFromPoint(x / factor, y / factor) as HTMLElement | null;
            groupId = el?.closest<HTMLElement>("[data-drop-group]")?.dataset.dropGroup ?? null;
          } catch {
            /* ignore hit-test failures */
          }

          for (const path of paths) {
            try {
              await addManualFromPath(path, groupId);
            } catch (e) {
              showToast(String(e), true);
            }
          }
        });
        if (cancelled) unlisten();
      } catch {
        /* not running inside Tauri */
      }
    })();

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [addManualFromPath, showToast]);

  async function handleLaunch(game: Game, sourceId?: string) {
    if (gameBusy(game)) return;
    if (game.missing) { openGame(game); return; }
    setLaunchStates(prev => ({ ...prev, [game.id]: { gameId: game.id, sourceId: sourceId ?? game.id, state: "launching" } }));
    try {
      await invoke<Game>("launch_game", { id: game.id, sourceId: sourceId ?? null });
    } catch (e) {
      setLaunchStates(prev => ({ ...prev, [game.id]: { gameId: game.id, sourceId: sourceId ?? game.id, state: "failed", message: String(e) } }));
      showToast(String(e), true);
    }
  }

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    const received = new Set<string>();
    void (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        const stop = await listen<LaunchStatus>("launch-status", event => {
          if (cancelled) return;
          const status = event.payload;
          received.add(status.gameId);
          setLaunchStates(prev => ({ ...prev, [status.gameId]: status }));
          if (status.state === "failed") showToast(status.message ?? "Could not launch the game", true);
          if (status.state === "finished") showToast("Session finished — playtime saved");
          if (status.state === "running" || status.state === "finished") {
            if (status.gameId !== MINECRAFT_ID) {
              void invoke<Game>("get_game", { id: status.gameId }).then(updated => {
                if (!cancelled) setGames(prev => prev.map(game => game.id === updated.id ? asLibraryGame(updated) : game));
              }).catch(() => undefined);
            }
            void refreshStats();
          }
        });
        if (cancelled) { stop(); return; }
        unlisten = stop;
        const snapshot = await invoke<LaunchStatus[]>("launch_statuses");
        if (!cancelled) setLaunchStates(prev => ({ ...Object.fromEntries(snapshot.filter(status => !received.has(status.gameId)).map(status => [status.gameId, status])), ...prev }));
      } catch { /* Browser preview has no native session service. */ }
    })();
    return () => { cancelled = true; unlisten?.(); };
  }, [showToast, refreshStats]);

  async function handleTogglePin(game: Game) {
    try {
      const updated = await invoke<Game>("set_pinned", { id: game.id, pinned: !game.pinned });
      setGames(prev => prev.map(item => item.id === updated.id ? asLibraryGame(updated) : item));
      showToast(updated.pinned ? "Pinned above your games" : "Game unpinned");
    } catch (error) { showToast(String(error), true); }
  }

  async function handleHide(game: Game) {
    try {
      const hide = !game.hidden;
      const updated = await invoke<Game>("set_hidden", { id: game.id, hidden: hide });
      if (showHidden) {
        if (!hide) {
          setGames((prev) => prev.filter((g) => g.id !== game.id));
          if (selectedId === game.id) setSelectedId(null);
        } else {
          setGames((prev) => prev.map((g) => (g.id === updated.id ? asLibraryGame(updated) : g)));
        }
      } else if (hide) {
        setGames((prev) => prev.filter((g) => g.id !== game.id));
        if (selectedId === game.id) setSelectedId(null);
      }
      await refreshStats();
      if (hide) {
        showToast(`Hidden ${game.name}`, false, () => {
          void (async () => {
            const restored = await invoke<Game>("set_hidden", { id: game.id, hidden: false });
            setGames((prev) =>
              prev.some((g) => g.id === restored.id)
                ? prev.map((g) => (g.id === restored.id ? asLibraryGame(restored) : g))
                : [...prev, asLibraryGame(restored)],
            );
            await refreshStats();
          })();
        });
      } else {
        showToast(`Restored ${game.name}`);
      }
    } catch (e) {
      showToast(String(e), true);
    }
  }

  async function handleRemove(game: Game) {
    try {
      const snapshot = await invoke<Game>("remove_game", { id: game.id });
      setGames((prev) => prev.filter((g) => g.id !== game.id));
      setCoverMap((m) => {
        const next = { ...m };
        delete next[game.id];
        return next;
      });
      if (selectedId === game.id) setSelectedId(null);
      await refreshStats();
      let undone = false;
      showToast(`Removed ${game.name}`, false, () => {
        undone = true;
        void (async () => {
          const restored = await invoke<Game>("restore_game", { game: snapshot });
          setGames((prev) => [...prev.filter((g) => g.id !== restored.id), asLibraryGame(restored)]);
          await refreshStats();
        })();
      });
      window.setTimeout(() => {
        if (!undone) invoke("finalize_remove", { id: game.id }).catch(() => undefined);
      }, 7000);
    } catch (e) {
      showToast(String(e), true);
    }
  }

  async function handleOpenFolder(game: Game) {
    try {
      await invoke("open_install_folder", { id: game.id });
    } catch (e) {
      showToast(String(e), true);
    }
  }

  async function handleOpenSaveFolder(game: Game) {
    try {
      await invoke("launch_action", { id: game.id, action: "save_folder" });
    } catch (e) {
      showToast(String(e), true);
    }
  }

  function captureLibraryScroll() {
    if (selectedId || mainView !== "library") return;
    const main = document.querySelector(".main") as HTMLElement | null;
    if (main) libraryScrollRef.current = main.scrollTop;
  }

  function openGame(game: Game, tileKey?: string) {
    captureLibraryScroll();
    const reduce = document.body.classList.contains("reduce-motion");
    const tile = document.querySelector<HTMLElement>(tileKey
      ? `[data-focus-key="${CSS.escape(tileKey)}"] .cover`
      : `[data-focus-key="game:${CSS.escape(game.id)}"] .cover, [data-focus-key="member:${CSS.escape(game.id)}"] .cover`);
    const from = tile?.getBoundingClientRect();
    window.clearTimeout(flyTimer.current);
    if (tile && from && from.width > 8 && !reduce) {
      const img = tile.querySelector("img") as HTMLImageElement | null;
      setFly({
        from,
        src: img?.currentSrc || img?.src || coverSrc(game) || null,
        name: game.name,
        game,
      });
      setFlyDone(false);
      flyTimer.current = window.setTimeout(() => { setFly(null); setFlyDone(true); }, 1200);
    } else {
      setFly(null);
      setFlyDone(true);
    }
    setMainView("library");
    setSelectedId(game.id);
    setNavActive(false);
  }

  const randomPool = filtered.filter(game => !game.missing && !gameBusy(game));
  function handleRandomLaunch() {
    if (!randomPool.length) { showToast("No available games in this view", true); return; }
    setRandomOpen(true);
  }

  async function saveViewSettings(changes: Pick<AppSettings, "libraryLayout">) {
    await invoke("save_library_view", { changes });
    setSettings(previous => ({ ...previous, ...changes }));
  }

  const layout = settings.libraryLayout === "list" ? "list" : "grid";

  async function toggleBigPicture() {
    const win = getCurrentWindow();
    if (!bigPicture) {
      flushSync(() => {
        setSettingsOpen(false);
        setSystemOpen(false);
        setMainView("library");
        setSelectedId(null);
        setNavActive(false);
        setEnteringBp(true);
      });
      await loadBigPicture();
      flushSync(() => setBigPicture(true));
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      try {
        await win.setFullscreen(true);
      } catch {
        /* ignore */
      }
      return;
    }
    flushSync(() => setEnteringBp(true));
    try {
      await win.setFullscreen(false);
    } catch {
      /* ignore */
    }
    setBigPicture(false);
    setEnteringBp(false);
  }

  async function refreshGroupsLocal(next?: GameGroup) {
    if (next) {
      setGroups((prev) => {
        const rest = prev.filter((g) => g.id !== next.id);
        return [...rest, next].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      });
      return;
    }
    await refreshGroups();
  }

  async function handleCreateGroup() {
    setGroupNameModal({ mode: "create" });
  }

  async function confirmCreateGroup(name: string) {
    const group = await invoke<GameGroup>("create_group", {
      name,
      gameIds: [],
    });
    await refreshGroupsLocal(group);
    persistLibraryOrder(captureCurrentOrder(group), sortBy === "custom");
    showToast(`Created "${group.name}"`);
    setExpandedGroupId(group.id);
  }

  async function applyGroupMoves(moves: GroupMove[], order: string[]) {
    const [updated, inverse] = await invoke<[GameGroup[], GroupMove[]]>("move_group_games", { moves });
    setGroups(updated);
    setAddToGroupTarget(current => current ? updated.find(g => g.id === current.id) ?? null : null);
    persistOrderRef.current(order, false, updated);
    return inverse;
  }

  async function moveGames(ids: string[], destination: GameGroup | null) {
    const toGroup = destination?.id ?? null;
    const moves = ids.map(gameId => ({
      gameId, toGroup,
      fromGroup: groups.find(group => group.gameIds.includes(gameId))?.id ?? null,
    })).filter(move => move.fromGroup !== toGroup);
    if (!moves.length) {
      showToast("Those games are already in this group");
      return false;
    }
    const previous = libraryOrderRef.current;
    const order = [...previous];
    const source = groups.find(g => g.id === moves[0].fromGroup);
    if (!destination && source) {
      const index = order.indexOf(groupOrderKey(source.id));
      order.splice(index < 0 ? order.length : index + 1, 0, ...moves.map(m => gameOrderKey(m.gameId)));
    }
    try {
      const undo = await applyGroupMoves(moves, order);
      const message = destination
        ? `Moved ${moves.length === 1 ? "game" : moves.length + " games"} to "${destination.name}"`
        : `Removed from "${source?.name}"`;
      showToast(message, false, () => {
        void applyGroupMoves(undo, previous)
          .then(() => showToast("Move undone"))
          .catch(e => showToast(String(e), true));
      });
      return true;
    } catch (e) {
      showToast(String(e), true);
      return false;
    }
  }

  async function handleAddToGroup(game: Game, group: GameGroup) {
    if (await moveGames([game.id], group)) setAddGameToGroupTarget(null);
  }

  function handleRenameGroup(group: GameGroup) {
    setGroupNameModal({ mode: "rename", group });
  }

  async function confirmRenameGroup(group: GameGroup, name: string) {
    const updated = await invoke<GameGroup>("rename_group", {
      id: group.id,
      name,
    });
    await refreshGroupsLocal(updated);
    showToast("Group renamed");
  }

  async function handleDeleteGroup(group: GameGroup) {
    if (!confirm(`Delete group "${group.name}"? Games stay in your library.`)) return;
    try {
      const memberKeys = group.gameIds.map((id) => gameOrderKey(id));
      await invoke("delete_group", { id: group.id });
      setGroups((prev) => prev.filter((g) => g.id !== group.id));
      if (expandedGroupId === group.id) setExpandedGroupId(null);
      const without = libraryOrder.filter((k) => k !== groupOrderKey(group.id));
      const insertAt = Math.max(0, libraryOrder.indexOf(groupOrderKey(group.id)));
      const next = [...without];
      next.splice(insertAt, 0, ...memberKeys.filter((k) => !without.includes(k)));
      persistLibraryOrder(next, sortBy === "custom");
      showToast(`Deleted "${group.name}"`);
    } catch (e) {
      showToast(String(e), true);
    }
  }

  function persistSort(v: SortMode) {
    setSortBy(v);
    const changes = { sortBy: v, libraryOrder: JSON.stringify(libraryOrder) };
    setSettings(previous => ({ ...previous, ...changes }));
    void invoke("save_library_view", { changes }).catch(error => showToast(String(error), true));
  }

  // View changes must never write back a stale theme or credentials.
  useEffect(() => {
    if (loading) return;
    const save = () => {
      const changes = { sortBy, libraryOrder: JSON.stringify(libraryOrder) };
      void invoke("save_library_view", { changes }).catch(() => undefined);
    };
    window.addEventListener("beforeunload", save);
    return () => window.removeEventListener("beforeunload", save);
  }, [loading, sortBy, libraryOrder]);

  const modalOpen =
    randomOpen || systemOpen || settingsOpen ||
    addToGroupTarget != null ||
    addGameToGroupTarget != null ||
    groupNameModal != null ||
    bulkAddOpen ||
    mergeOpen ||
    coverPickQueue.length > 0;

  const moveFocus = useCallback(
    (dx: number, dy: number) => {
      const keys = focusablesRef.current;
      if (keys.length === 0) return;
      setNavActive(true);
      let idx = focusKeyRef.current ? keys.indexOf(focusKeyRef.current) : -1;
      if (idx < 0) {
        setFocusKey(keys[0]);
        return;
      }
      if (dx !== 0) {
        idx = Math.max(0, Math.min(keys.length - 1, idx + dx));
      } else if (dy !== 0) {
        const row = focusRows.findIndex(items => items.includes(keys[idx]));
        const next = focusRows[row + dy];
        if (row >= 0 && next) {
          const col = focusRows[row].indexOf(keys[idx]);
          setFocusKey(next[Math.min(col, next.length - 1)]);
        }
        return;
      }
      setFocusKey(keys[idx]);
    },
    [focusRows],
  );

  const activateFocus = useCallback(() => {
    const keys = focusablesRef.current;
    if (!navActiveRef.current || !focusKeyRef.current) {
      if (keys[0]) {
        setNavActive(true);
        setFocusKey(keys[0]);
      }
      return;
    }
    const key = focusKeyRef.current;
    if (key.startsWith("group:")) {
      const id = key.slice(6);
      setExpandedGroupId((cur) => (cur === id ? null : id));
      return;
    }
    if (key.startsWith("game:") || key.startsWith("member:") || key.startsWith("recent:")) {
      const id = key.slice(key.indexOf(":") + 1);
      const game = games.find((g) => g.id === id);
      if (!game) return;
      if (selectMode) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
      } else {
        setSelectedId(id);
        setNavActive(false);
      }
    }
  }, [games, selectMode]);

  const exitSelectMode = useCallback(() => {
    setSelectMode(false);
    setSelectedIds(new Set());
    setBulkAddOpen(false);
  }, []);

  const toggleSelectMode = useCallback(() => {
    setSelectMode((v) => {
      if (v) setSelectedIds(new Set());
      return !v;
    });
    setAddMenuOpen(false);
  }, []);

  const handleBulkPin = useCallback(async () => {
    const ids = [...selectedIds];
    for (const id of ids) {
      const g = games.find((x) => x.id === id);
      if (g && !g.pinned) await handleTogglePin(g);
    }
    showToast(`Pinned ${ids.length}`);
    exitSelectMode();
  }, [selectedIds, games, exitSelectMode, showToast]);

  const handleBulkHide = useCallback(async () => {
    const ids = [...selectedIds];
    for (const id of ids) {
      const g = games.find((x) => x.id === id);
      if (g && !g.hidden) await handleHide(g);
    }
    showToast(`Hidden ${ids.length}`);
    exitSelectMode();
  }, [selectedIds, games, exitSelectMode, showToast]);

  async function handleBulkAddToGroup(group: GameGroup) {
    if (await moveGames([...selectedIds], group)) {
      setBulkAddOpen(false);
      exitSelectMode();
    }
  }


  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && e.target instanceof Element && e.target.closest("[data-window-controls]")) return;
      if (introTheme !== null) {
        if (e.key === "Escape" || e.key === " " || e.key === "Enter") {
          e.preventDefault();
          finishIntro();
        }
        return;
      }
      if (modalOpen) {
        if (e.key === "Escape") {
          setRandomOpen(false);
          setSystemOpen(false);
          if (settingsOpen) applySettingsAppearance(settings);
          setSettingsOpen(false);
          setAddToGroupTarget(null);
          setAddGameToGroupTarget(null);
          setGroupNameModal(null);
          setBulkAddOpen(false);
          setMergeOpen(false);
        }
        return;
      }

      if (bigPicture) return;

      if (e.key === "Escape") {
        e.preventDefault();
        if (addMenuOpen) {
          setAddMenuOpen(false);
          return;
        }
        if (storeFlyout) {
          setStoreFlyout(false);
          return;
        }
        if (selectedGame) {
          setSelectedId(null);
          setFly(null);
          setFlyDone(true);
          return;
        }
        if (selectMode) {
          exitSelectMode();
          return;
        }
        if (document.activeElement === searchRef.current && query) {
          setQuery("");
          return;
        }
        if (expandedGroupId) {
          if (focusKeyRef.current?.startsWith("member:")) setFocusKey(`group:${expandedGroupId}`);
          setExpandedGroupId(null);
          return;
        }
        if (query) setQuery("");
        (document.activeElement as HTMLElement | null)?.blur?.();
        return;
      }

      if (isTypingTarget(e.target)) {
        if (e.key === "Escape") (e.target as HTMLElement).blur();
        return;
      }

      if (e.key === "/" || (e.key === "k" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        if (!selectedGame) searchRef.current?.focus();
        return;
      }

      if ((e.target as HTMLElement).closest("button, select, summary, [role=dialog]")) return;

      if (selectedGame) {
        if (e.key === "Enter") {
          e.preventDefault();
          void handleLaunch(selectedGame);
        }
        return;
      }

      if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        toggleSelectMode();
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveFocus(-1, 0);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        moveFocus(1, 0);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        moveFocus(0, -1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        moveFocus(0, 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        activateFocus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    introTheme,
    finishIntro,
    modalOpen,
    settingsOpen,
    settings,
    applySettingsAppearance,
    addMenuOpen,
    selectedGame,
    selectMode,
    exitSelectMode,
    query,
    expandedGroupId,
    toggleSelectMode,
    moveFocus,
    activateFocus,
    bigPicture,
  ]);

  useEffect(() => {
    if (!addMenuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!addMenuRef.current?.contains(e.target as Node)) setAddMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [addMenuOpen]);

  useEffect(() => {
    const clearNavOnMouse = (e: PointerEvent) => {
      if (!navActiveRef.current) return;
      if (e.pointerType && e.pointerType !== "mouse") return;
      setNavActive(false);
      setFocusKey(null);
    };
    window.addEventListener("pointerdown", clearNavOnMouse, true);
    return () => window.removeEventListener("pointerdown", clearNavOnMouse, true);
  }, []);

  useEffect(() => {
    if (!navActive) return;
    if (focusKey && focusables.includes(focusKey)) return;
    setFocusKey(focusables[0] ?? null);
    if (focusables.length === 0) setNavActive(false);
  }, [focusables, focusKey, navActive]);

  const showFocus = navActive && !selectedGame;

  const overview = useLibraryOverview(mainView === "stats" && !bigPicture, stats, showToast);
  const minecraftRunning = launchStates[MINECRAFT_ID]?.state === "running";
  useEffect(() => {
    if (!minecraftRunning) return;
    const timer = window.setInterval(refreshStats, 60_000);
    return () => window.clearInterval(timer);
  }, [minecraftRunning, refreshStats]);

  useEffect(() => {
    if (!storeFlyout) return;
    const onDoc = (e: MouseEvent) => {
      const el = document.querySelector(".store-flyout");
      if (el && !el.contains(e.target as Node)) setStoreFlyout(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [storeFlyout]);

  const storeFilterActive = storeFilter !== "all";
  const emptyCopy = (() => {
    if (!loading && games.length === 0) {
      return {
        title: "No games found",
        body: "Choose Add to pick a game, or Refresh to scan your installed games.",
      };
    }
    if (query.trim()) {
      return { title: "No matches", body: `Nothing named "${query.trim()}" in this view.` };
    }
    if (libraryFilter === "favorites") {
      return { title: "No pinned games yet", body: "Pin a game to keep it above your games list." };
    }
    if (libraryFilter === "never") {
      return { title: "All caught up", body: "Every game in this view has been played at least once." };
    }
    if (libraryFilter === "missing") {
      return { title: "Nothing missing", body: "All scanned games still look installed." };
    }
    if (libraryFilter === "hidden") {
      return { title: "No hidden games", body: "Hidden titles stay out of the main grid until you restore them." };
    }
    if (storeFilterActive) {
      return { title: "No games from this store", body: "Refresh the library or pick another source in Stores." };
    }
    return { title: "No games match", body: "Try clearing filters or refreshing the library." };
  })();

  return (
    <>
    {introTheme !== null && <StartupIntro theme={introTheme} onFinish={finishIntro} />}
    <div className={`app-window${bigPicture ? " bp-open" : ""}`} inert={introTheme !== null}
      onClickCapture={bigPicture ? undefined : event => playDesktopAction(event.target)}>
      <Titlebar onError={showToast}>
        <div className="topbar">
          {mainView === "library" && !selectedGame && (
            <div className="topbar-tools">
              <div className="search-wrap">
                <span className="icon" aria-hidden>
                  <svg viewBox="0 0 24 24">
                    <path
                      fill="currentColor"
                      d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14"
                    />
                  </svg>
                </span>
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search"
                  aria-label="Search games"
                />
              </div>
              <LibraryFilters value={libraryFilter} onChange={setLibraryFilter} />
              <div className="filter-chips">
                <div className="store-flyout">
                  <button
                    type="button"
                    className={`chip-btn${storeFlyout || storeFilterActive ? " active" : ""}`}
                    aria-haspopup="menu"
                    aria-expanded={storeFlyout}
                    onClick={() => setStoreFlyout((v) => !v)}
                  >
                    {storeFilterActive
                      ? (STORE_FILTER_OPTIONS.find((s) => s.id === storeFilter)?.label ?? "Stores")
                      : "Stores"} <span className="custom-select-caret" aria-hidden>▾</span>
                  </button>
                  {storeFlyout && (
                    <div className="icon-menu-panel store-menu" role="menu">
                      {[{ id: "all" as LibraryFilter, label: "All stores" }, ...STORE_FILTER_OPTIONS].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          role="menuitem"
                          className={storeFilter === s.id ? "active" : ""}
                          onClick={() => {
                            setStoreFilter(s.id);
                            setStoreFlyout(false);
                          }}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <CustomSelect
                value={sortBy}
                options={SORT_OPTIONS}
                onChange={persistSort}
                ariaLabel="Sort games"
                triggerLabel="Sort"
              />
            </div>
          )}
        </div>
      </Titlebar>
    <div
      className={`app-shell${bigPicture ? " big-picture" : ""}`}
    >
      <aside className="sidebar" aria-label="Main">
        <nav className="sidebar-nav">
          <button
            type="button"
            className={`sidebar-btn${mainView === "library" && !selectedGame ? " active" : ""}`}
            onClick={() => {
              setMainView("library");
              setSelectedId(null);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h4v16H3zM10 4h4v16h-4zM16 5l4-1 3 15-4 1zM3 8h4m3 8h4" /></svg>
            <span className="sidebar-btn-label">Library</span>
            {!loading && <span className="sidebar-btn-meta">{stats.total}</span>}
          </button>
          <button
            type="button"
            className={`sidebar-btn${mainView === "stats" ? " active" : ""}`}
            onClick={() => {
              captureLibraryScroll();
              setSelectedId(null);
              setMainView("stats");
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M5 16v-5h2v5zm6 0V4h2v12zm6 0V8h2v8z" /></svg>
            <span className="sidebar-btn-label">Stats</span>
            {!loading && (
              <span className="sidebar-btn-meta">
                {stats.totalPlaytimeMinutes > 0
                  ? formatPlaytime(stats.totalPlaytimeMinutes)
                  : "0h"}
              </span>
            )}
          </button>
        </nav>
        <div className="sidebar-foot">
          {settings.showTools && <button
            type="button"
            className={`sidebar-btn${systemOpen ? " active" : ""}`}
            onClick={() => setSystemOpen(true)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3" /></svg>
            System
          </button>}
          <button
            type="button"
            className={`sidebar-btn${bigPicture ? " active" : ""}`}
            data-silent
            onPointerEnter={() => void loadBigPicture()}
            onClick={() => void toggleBigPicture()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="14" rx="2" /><path d="M8 21h8m-4-3v3" /></svg>
            Big Picture
          </button>
          <button type="button" className={`sidebar-btn${settingsOpen ? " active" : ""}`} onClick={() => setSettingsOpen(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" stroke="none" fillRule="evenodd" d="M10 1h4l.45 2.6 2.2.94L19 3.1 21 5l-1.45 2.4.92 2.13L23 10v4l-2.53.46-.92 2.14L21 19l-2 1.9-2.35-1.44-2.2.94L14 23h-4l-.45-2.6-2.2-.94L5 20.9 3 19l1.45-2.4-.92-2.14L1 14v-4l2.53-.47.92-2.13L3 5l2-1.9 2.35 1.44 2.2-.94zM16.2 12a4.2 4.2 0 1 0-8.4 0 4.2 4.2 0 1 0 8.4 0" />
            </svg>
            Settings
          </button>
        </div>
      </aside>

      <div className="app-col">
        {mainView === "library" && !selectedGame && <div className="library-viewbar">
          <span className="library-count">{filtered.length} games</span>
          {(query || libraryFilter !== "all" || storeFilter !== "all") && <button className="btn btn-subtle" onClick={() => { setQuery(""); setLibraryFilter("all"); setStoreFilter("all"); }}>Clear filters</button>}
          <div className="library-actions" role="group" aria-label="Library actions">
            <button
              type="button"
              className="icon-btn"
              aria-label="Random game"
              data-tip="Random"
              onClick={handleRandomLaunch}
            >
              <svg viewBox="0 0 24 24" aria-hidden>
                <path
                  fill="currentColor"
                  d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM7.5 18c-.83 0-1.5-.67-1.5-1.5S6.67 15 7.5 15s1.5.67 1.5 1.5S8.33 18 7.5 18zm0-9C6.67 9 6 8.33 6 7.5S6.67 6 7.5 6 9 6.67 9 7.5 8.33 9 7.5 9zm4.5 4.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm4.5 4.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm0-9c-.83 0-1.5-.67-1.5-1.5S15.67 6 16.5 6s1.5.67 1.5 1.5S17.33 9 16.5 9z"
                />
              </svg>
            </button>
            <button
              type="button"
              className={`icon-btn${selectMode ? " active" : ""}`}
              aria-label={selectMode ? "Exit select" : "Select"}
              data-tip="Select"
              aria-pressed={selectMode}
              onClick={toggleSelectMode}
            >
              <svg viewBox="0 0 24 24" aria-hidden>
                <path
                  fill="currentColor"
                  d="M9 3h6v2H9V3zm-4 4h14v2H5V7zm2 4h10v2H7v-2zm2 4h6v2H9v-2zm-2 4h10v2H7v-2z"
                />
              </svg>
            </button>
            <div className="icon-menu" ref={addMenuRef}>
              <button
                type="button"
                className={`icon-btn${addMenuOpen ? " active" : ""}`}
                aria-label="Add"
                data-tip="Add"
                aria-expanded={addMenuOpen}
                aria-haspopup="menu"
                onClick={() => setAddMenuOpen((v) => !v)}
              >
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path
                    fill="currentColor"
                    d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z"
                  />
                </svg>
              </button>
              {addMenuOpen && (
                <div className="icon-menu-panel" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAddMenuOpen(false);
                      void handleAddManual();
                    }}
                  >
                    Game
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAddMenuOpen(false);
                      void handleCreateGroup();
                    }}
                  >
                    Group
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label={scanning ? "Scanning library" : "Refresh library"}
              data-tip={scanning ? "Scanning…" : "Refresh"}
              onClick={() => void handleRescan()}
              disabled={scanning}
            >
              <svg viewBox="0 0 24 24" aria-hidden className={scanning ? "spin" : undefined}
                fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M13 4a8 8 0 1 0 7 8M11 1l3 3-3 3" />
              </svg>
            </button>
          </div>
          <div className="view-toggle" aria-label="Library layout">{(["grid", "list"] as const).map(mode => <button key={mode} className={`chip-btn${layout === mode ? " active" : ""}`} aria-pressed={layout === mode} onClick={() => void saveViewSettings({ libraryLayout: mode }).catch(error => showToast(String(error), true))}>{mode === "grid" ? "Grid" : "List"}</button>)}</div>
        </div>}
        <main className="main">
          <div
            className="library-home"
            aria-busy={loading || scanning}
            data-library-hidden={selectedGame || mainView !== "library" ? "true" : undefined}
            hidden={!!selectedGame || mainView !== "library"}
          >
              {!loading && games.length === 0 ? (
                <div className="empty empty-filter">
                  <div className="empty-art" aria-hidden>
                    <span />
                    <span />
                    <span />
                  </div>
                  <h2>{emptyCopy.title}</h2>
                  <p>{emptyCopy.body}</p>
                  <button type="button" className="btn btn-primary" onClick={() => void handleRescan()}>
                    Refresh library
                  </button>
                </div>
              ) : (
                <GameGrid
                  pinnedOnly={libraryFilter === "favorites"}
                  showRecent={libraryFilter === "all" && !query.trim()}
                  layout={layout}
                  onTogglePin={handleTogglePin}
                  games={filtered}
                  groups={groups}
                  coverMap={coverMap}
                  emptyTitle={emptyCopy.title}
                  emptyBody={emptyCopy.body}
                  active={!selectedGame && mainView === "library"}
                  libraryOrder={displayedOrder}
                  expandedGroupId={expandedGroupId}
                  onExpandedGroupChange={(id) => {
                    setNavActive(false);
                    setExpandedGroupId(id);
                  }}
                  focusKey={showFocus ? focusKey : null}
                  selectMode={selectMode}
                  selectedIds={selectedIds}
                  onToggleSelect={(g, key) => {
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(g.id)) next.delete(g.id);
                      else next.add(g.id);
                      return next;
                    });
                    setFocusKey(key);
                  }}
                  onFocusRowsChange={setFocusRows}
                  onOpen={openGame}
                  onLaunch={handleLaunch}
                  onOpenSaveFolder={handleOpenSaveFolder}

                  onHide={handleHide}
                  onOpenFolder={handleOpenFolder}
                  onAddGame={handleAddManual}
                  onRenameGroup={handleRenameGroup}
                  onDeleteGroup={handleDeleteGroup}
                  onAddToGroup={handleAddToGroup}
                  onRequestAddToGroup={(g) => setAddGameToGroupTarget(g)}
                  onCreateGroup={handleCreateGroup}
                  onRemoveFromGroup={(_, game) => void moveGames([game.id], null)}
                  onReorder={(next) => persistLibraryOrder(next, true)}
                  onAddGamesToGroup={(g) => setAddToGroupTarget(g)}
                />
              )}
          </div>
          {selectedGame ? (
            <GameDetail
              onTogglePin={handleTogglePin}
              onRescan={() => void handleRescan()}
              game={selectedGame}
              coverDataUrl={coverMap[selectedGame.id]}
              coverHidden={!flyDone}
              onBack={() => {
                setSelectedId(null);
                setFly(null);
                setFlyDone(true);
              }}
              onLaunch={handleLaunch}
              onOpenSaveFolder={handleOpenSaveFolder}

              onRemove={handleRemove}
              onGameUpdated={(g) =>
                setGames((prev) =>
                  prev.map((x) => (x.id === g.id ? asLibraryGame({ ...x, ...g }) : x)),
                )
              }
              onCoverUpdated={(id, dataUrl) => {
                setCoverMap((m) => ({ ...m, [id]: dataUrl }));
              }}
            />
          ) : mainView === "stats" ? (
            <StatsPage
              overview={overview}
              onOpenGame={(id) => {
                const g = games.find((x) => x.id === id);
                if (g) openGame(g);
              }}
            />
          ) : null}
        </main>
      </div>

      {selectMode && !selectedGame && (
        <div className="bulk-bar" role="toolbar" aria-label="Bulk actions">
          <span className="bulk-count">{selectedIds.size} selected</span>
          <button
            type="button"
            className="btn"
            disabled={selectedIds.size === 0}
            onClick={() => void handleBulkPin()}
          >
            Pin games
          </button>
          <button
            type="button"
            className="btn"
            disabled={selectedIds.size === 0}
            onClick={() => void handleBulkHide()}
          >
            Hide
          </button>
          <button
            type="button"
            className="btn"
            disabled={selectedIds.size === 0}
            onClick={() => setBulkAddOpen(true)}
          >
            Add to group...
          </button>
          <button type="button" className="btn" onClick={exitSelectMode}>
            Cancel
          </button>
        </div>
      )}


      {fly && !flyDone && (
        <FlyCover
          fly={fly}
          onDone={() => {
            setFly(null);
            setFlyDone(true);
          }}
        />
      )}

      {coverPickQueue[0] && !settingsOpen && !mergeOpen && !selectedId && !bigPicture && (
        <CoverPickModal
          group={coverPickQueue[0]}
          index={0}
          total={coverPickQueue.length}
          onPick={(path) => void handleCoverPick(path)}
          onSkip={skipCoverPick}
        />
      )}

      <MergeModal
        open={mergeOpen}
        games={
          selectedIds.size >= 2
            ? games.filter((g) => selectedIds.has(g.id))
            : []
        }
        groups={dupGroups}
        coverMap={coverMap}
        onClose={() => setMergeOpen(false)}
        onMerge={async (keepId, sourceIds) => {
          const kept = await invoke<Game>("merge_games", { keepId, sourceIds });
          setGames((prev) => {
            const drop = new Set(sourceIds);
            return [...prev.filter((g) => !drop.has(g.id) && g.id !== keepId), asLibraryGame(kept)];
          });
          exitSelectMode();
          await refreshStats();
          await refreshGroups();
          showToast(`Linked copies of ${kept.name}`);
        }}
      />

      <BulkAddToGroupModal
        open={bulkAddOpen}
        gameCount={selectedIds.size}
        groups={groups}
        onClose={() => setBulkAddOpen(false)}
        onPick={(group) => void handleBulkAddToGroup(group)}
        onCreateGroup={() => {
          setBulkAddOpen(false);
          void handleCreateGroup();
        }}
      />

      <AddToGroupModal
        open={addGameToGroupTarget != null}
        game={addGameToGroupTarget}
        groups={groups}
        onClose={() => setAddGameToGroupTarget(null)}
        onPick={(group) => {
          if (addGameToGroupTarget) void handleAddToGroup(addGameToGroupTarget, group);
        }}
        onCreateGroup={handleCreateGroup}
      />

      <GroupAddModal
        open={addToGroupTarget != null}
        group={addToGroupTarget}
        members={
          addToGroupTarget
            ? addToGroupTarget.gameIds
                .map((id) => games.find((g) => g.id === id))
                .filter((g): g is Game => Boolean(g))
            : []
        }
        allGames={games}
        coverMap={coverMap}
        onClose={() => setAddToGroupTarget(null)}
        onAdd={(game) => {
          if (addToGroupTarget) void handleAddToGroup(game, addToGroupTarget);
        }}
      />

      <GroupNameModal
        open={groupNameModal != null}
        title={groupNameModal?.mode === "rename" ? "Rename group" : "Create group"}
        initialName={
          groupNameModal?.mode === "rename" ? groupNameModal.group.name : "New group"
        }
        confirmLabel={groupNameModal?.mode === "rename" ? "Rename" : "Create"}
        onClose={() => setGroupNameModal(null)}
        onConfirm={async (name) => {
          try {
            if (groupNameModal?.mode === "rename") {
              await confirmRenameGroup(groupNameModal.group, name);
            } else {
              await confirmCreateGroup(name);
            }
          } catch (e) {
            showToast(String(e), true);
            throw e;
          }
        }}
      />

      <SystemPage open={systemOpen} onClose={() => setSystemOpen(false)} />

      {enteringBp && !bigPicture && <div className="bp-enter-veil" aria-hidden />}
      {bigPicture && (
        <Suspense fallback={<div className="bp-enter-veil" aria-hidden />}>
          <BigPicture
            stats={stats}
            games={games.filter((g) => !g.hidden)}
            groups={groups}
            coverMap={coverMap}
            libraryOrder={libraryOrder}
            showTools={settings.showTools === true}
            onTogglePin={handleTogglePin}
            reduceMotion={settings.reduceMotion === true}
            onLaunch={handleLaunch}

            onOpenFolder={handleOpenFolder}
            onOpenSaveFolder={handleOpenSaveFolder}
            onExit={() => void toggleBigPicture()}
            onToast={showToast}
          />
        </Suspense>
      )}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={async (next) => {
          await invoke("save_settings", { settings: next });
          setSettings(next);
          if (isSortMode(next.sortBy)) setSortBy(next.sortBy);
          applySettingsAppearance(next);
          showToast("Settings saved");
          invoke("fetch_covers", { ids: null }).catch(() => undefined);
        }}
        onPreviewAppearance={previewAppearance}
        onResetArt={async (custom: boolean) => {
          await invoke("reset_art", { custom });
          setCoverMap({});
          setSelectedId(null);
          const list = await invoke<Game[]>("list_games");
          setGames(list.map(asLibraryGame));
          invoke("fetch_covers", { ids: null }).catch(() => undefined);
          showToast(custom ? "Custom artwork removed" : "Refreshing downloaded artwork…");
        }}
        onResetStats={async () => {
          await invoke("reset_all_stats");
          const list = await invoke<Game[]>("list_games");
          setGames(list.map(asLibraryGame));
          await refreshStats();
          showToast("Stats reset");
        }}
      />

      {randomOpen && randomPool.length > 0 && <RandomPickModal games={randomPool} coverMap={coverMap} onClose={() => setRandomOpen(false)} onPlay={game => { setRandomOpen(false); void handleLaunch(game); }} />}

      {toast && (
        <div className={`toast${toast.error ? " error" : ""}`} role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              className="toast-undo"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
    </div>
    {/* Keep native window actions and update prompts accessible above the inert startup UI. */}
    <div data-window-controls>
      <WindowClose onError={showToast} />
      <UpdateChecker />
    </div>
    </>
  );
}

export default App;
