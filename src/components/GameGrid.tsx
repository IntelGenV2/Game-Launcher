import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  LibraryDrag,
  LibraryDropTarget,
  PointerDragSession,
  dropTargetKey,
  libraryDragKey,
  resolveDropTarget,
  shouldActivateDrag,
} from "../dnd";
import {
  Game,
  GameGroup,
  coverSrc,
  gameOrderKey,
  groupOrderKey,
  reconcileLibraryOrder,
} from "../types";
import { GameTile } from "./GameTile";
import { GroupTile } from "./GroupTile";
import { useGroupLayout } from "../hooks/useGroupLayout";

interface Props {
  pinnedOnly?: boolean;
  showRecent?: boolean;
  layout: "grid" | "list";
  onTogglePin: (game: Game) => void;
  games: Game[];
  groups: GameGroup[];
  coverMap: Record<string, string>;
  libraryOrder: string[];
  expandedGroupId: string | null;
  onExpandedGroupChange: (id: string | null) => void;
  onOpen: (game: Game, key: string) => void;
  onLaunch: (game: Game) => void;
  onHide: (game: Game) => void;
  onOpenFolder: (game: Game) => void;
  onAddGame: () => void;
  onRenameGroup: (group: GameGroup) => void;
  onDeleteGroup: (group: GameGroup) => void;
  onAddToGroup: (game: Game, group: GameGroup) => void;
  onRequestAddToGroup: (game: Game) => void;
  onCreateGroup: () => void;
  onRemoveFromGroup: (group: GameGroup, game: Game) => void;
  onReorder: (nextOrder: string[]) => void;
  onAddGamesToGroup: (group: GameGroup) => void;
  focusKey?: string | null;
  selectMode?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (game: Game, key: string) => void;
  onFocusRowsChange?: (rows: string[][]) => void;
  onOpenSaveFolder?: (game: Game) => void;
  emptyTitle?: string;
  emptyBody?: string;
  active?: boolean;
}

type DragPreview = {
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  width: number;
  title: string;
  cover: string | null;
  initial: string;
  stacked?: { cover: string | null; initial: string }[];
};

export function GameGrid({
  pinnedOnly = false,
  showRecent = false,
  layout,
  onTogglePin,
  games,
  groups,
  coverMap,
  libraryOrder,
  expandedGroupId,
  onExpandedGroupChange,
  onOpen,
  onLaunch,
  onHide,
  onOpenFolder,
  onAddGame,
  onRenameGroup,
  onDeleteGroup,
  onAddToGroup,
  onRequestAddToGroup,
  onCreateGroup,
  onRemoveFromGroup,
  onReorder,
  onAddGamesToGroup,
  focusKey = null,
  selectMode = false,
  selectedIds,
  onToggleSelect,
  onFocusRowsChange,
  onOpenSaveFolder,
  emptyTitle,
  emptyBody,
  active = true,
}: Props) {
  const gamesGridRef = useRef<HTMLDivElement>(null);
  const { sectionsRef, shownId } = useGroupLayout(expandedGroupId, active);
  const [cols, setCols] = useState(1);
  const [wideList, setWideList] = useState(false);
  const [drag, setDrag] = useState<LibraryDrag | null>(null);
  const [dropTarget, setDropTarget] = useState<LibraryDropTarget>(null);
  const [preview, setPreview] = useState<DragPreview | null>(null);
  const sessionRef = useRef<PointerDragSession | null>(null);
  const dragRef = useRef<LibraryDrag | null>(null);
  const dropRef = useRef<LibraryDropTarget>(null);
  const orderRef = useRef<string[]>([]);
  const gameByIdRef = useRef<Map<string, Game>>(new Map());
  const groupByIdRef = useRef<Map<string, GameGroup>>(new Map());
  const coverMapRef = useRef(coverMap);
  const callbacksRef = useRef({ onAddToGroup, onReorder });
  coverMapRef.current = coverMap;

  const gameById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const groupById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const order = useMemo(
    () => reconcileLibraryOrder(libraryOrder, games, groups),
    [libraryOrder, games, groups],
  );

  orderRef.current = order;
  gameByIdRef.current = gameById;
  groupByIdRef.current = groupById;
  callbacksRef.current = { onAddToGroup, onReorder };
  dragRef.current = drag;
  dropRef.current = dropTarget;

  const groupedIds = useMemo(() => new Set(groups.flatMap((g) => g.gameIds)), [groups]);
  const pinnedGames = useMemo(() => games.filter(game => game.pinned), [games]);
  const recentGame = useMemo(() => {
    if (!showRecent || pinnedOnly) return null;
    let latest: Game | null = null;
    let latestTime = 0;
    for (const game of games) {
      if (game.pinned || game.hidden || game.missing || !game.lastPlayedAt) continue;
      const time = Date.parse(game.lastPlayedAt);
      if (time > latestTime) {
        latest = game;
        latestTime = time;
      }
    }
    return latest;
  }, [games, pinnedOnly, showRecent]);
  const hasShortcuts = pinnedGames.length > 0 || !!recentGame;
  const split = !!recentGame && pinnedGames.length > 0 && (layout === "list" ? wideList : cols > 1);
  const pinCols = split ? Math.max(1, Math.min(pinnedGames.length, cols - 1)) : cols;

  const groupItems = useMemo(() => {
    if (pinnedOnly) return [];
    const keys = order.filter((k) => k.startsWith("group:"));
    const items: {
      group: GameGroup;
      members: Game[];
      expanded: boolean;
    }[] = [];
    for (const key of keys) {
      const group = groupById.get(key.slice(6));
      if (!group) continue;
      const members = group.gameIds
        .map((id) => gameById.get(id))
        .filter((g): g is Game => Boolean(g) && !g?.pinned);
      if (group.gameIds.length > 0 && members.length === 0) continue;
      items.push({
        group,
        members,
        expanded: expandedGroupId === group.id,
      });
    }
    return items;
  }, [order, groupById, gameById, games, expandedGroupId, pinnedOnly]);

  const ungroupedGames = useMemo(() => {
    const keys = order.filter((k) => k.startsWith("game:"));
    const list: Game[] = [];
    for (const key of keys) {
      const game = gameById.get(key.slice(5));
      if (!game || game.pinned || groupedIds.has(game.id)) continue;
      if (!games.some((g) => g.id === game.id)) continue;
      list.push(game);
    }
    return list;
  }, [order, gameById, groupedIds, games]);

  useLayoutEffect(() => {
    const el = gamesGridRef.current;
    if (!el) return;
    const measure = () => {
      // Read the rendered tracks so virtualization follows responsive card sizes.
      const columns = getComputedStyle(el).gridTemplateColumns;
      setCols(layout === "list" ? 1 : columns.split(" ").length);
      setWideList(layout === "list" && el.clientWidth >= 900);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const mo = new MutationObserver(measure);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style", "data-theme"],
    });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [ungroupedGames.length, groupItems.length, layout, pinnedOnly, hasShortcuts]);

  const [visibleRange, setVisibleRange] = useState({ from: 0, to: 24, rowH: 260 });
  useEffect(() => {
    if (!active) return;
    const scroller = document.querySelector(".main") as HTMLElement | null;
    const grid = gamesGridRef.current;
    if (!scroller || !grid) return;
    const update = () => {
      const c = Math.max(1, cols);
      const minRaw = getComputedStyle(document.documentElement).getPropertyValue("--card-min").trim();
      const min = parseFloat(minRaw) || 150;
      const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
      const tile = grid.querySelector<HTMLElement>(".tile");
      const rowH = tile ? tile.offsetHeight + gap : layout === "list" ? 88 : Math.max(180, min * 1.65);
      const gridRect = grid.getBoundingClientRect();
      const scrollerRect = scroller.getBoundingClientRect();
      const gridTop = gridRect.top - scrollerRect.top + scroller.scrollTop;
      const startRow = Math.max(0, Math.floor((scroller.scrollTop - gridTop) / rowH) - 1);
      const visRows = Math.max(3, Math.ceil(scroller.clientHeight / rowH) + 2);
      let from = startRow * c;
      let to = from + visRows * c;
      if (focusKey?.startsWith("game:")) {
        const idx = ungroupedGames.findIndex((g) => `game:${g.id}` === focusKey);
        if (idx >= 0) {
          from = Math.min(from, Math.max(0, idx - c));
          to = Math.max(to, idx + c + 1);
        }
      }
      from = Math.max(0, Math.floor(Math.min(from, Math.max(0, ungroupedGames.length - 1)) / c) * c);
      to = Math.min(ungroupedGames.length, Math.ceil(to / c) * c);
      setVisibleRange((prev) =>
        prev.from === from && prev.to === to && prev.rowH === rowH ? prev : { from, to, rowH },
      );
    };
    update();
    // Row spacing can change even if the grid keeps the same number of columns.
    const resize = new ResizeObserver(update);
    resize.observe(grid);
    scroller.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      resize.disconnect();
      scroller.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [cols, ungroupedGames, groupItems, focusKey, active, layout, split, pinCols]);

  // Keep arrow navigation in visual order, including any pins that wrap below the shortcut.
  const focusRows = useMemo(() => {
    const rows: string[][] = [];
    const appendRows = (keys: string[], width: number) => {
      for (let i = 0; i < keys.length; i += width) rows.push(keys.slice(i, i + width));
    };
    const groupKeys: string[] = [];
    for (const item of groupItems) {
      groupKeys.push(`group:${item.group.id}`);
      if (item.expanded) {
        for (const g of item.members) groupKeys.push(`member:${g.id}`);
      }
    }
    appendRows(groupKeys, cols);
    const firstPinRow = rows.length;
    appendRows(pinnedGames.map(g => gameOrderKey(g.id)), pinCols);
    if (recentGame) {
      const key = `recent:${recentGame.id}`;
      if (split) rows[firstPinRow].push(key);
      else rows.push([key]);
    }
    if (!pinnedOnly) appendRows(ungroupedGames.map(g => gameOrderKey(g.id)), cols);
    return rows;
  }, [groupItems, cols, pinnedGames, pinCols, recentGame, split, pinnedOnly, ungroupedGames]);

  useEffect(() => {
    onFocusRowsChange?.(focusRows);
  }, [focusRows, onFocusRowsChange]);

  useEffect(() => {
    if (!focusKey) return;
    const safe = focusKey.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const el = document.querySelector(`[data-focus-key="${safe}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [focusKey]);

  useEffect(() => {
    document.body.classList.toggle("library-dragging", drag != null);
    return () => document.body.classList.remove("library-dragging");
  }, [drag]);

  function moveKey(fromKey: string, beforeKey: string | null) {
    const current = orderRef.current;
    if (!fromKey.startsWith("game:") && !fromKey.startsWith("group:")) return;
    const next = [...current];
    const fromIdx = next.indexOf(fromKey);
    if (fromIdx < 0) return;
    next.splice(fromIdx, 1);
    if (!beforeKey) next.push(fromKey);
    else {
      let toIdx = next.indexOf(beforeKey);
      if (toIdx < 0) toIdx = next.length;
      next.splice(toIdx, 0, fromKey);
    }
    callbacksRef.current.onReorder(next);
  }

  function commitDrop(payload: LibraryDrag, target: LibraryDropTarget) {
    if (!target) return;
    if (target.kind === "group") {
      const group = groupByIdRef.current.get(target.groupId);
      if (!group) return;
      if (payload.type === "game") {
        const game = gameByIdRef.current.get(payload.gameId);
        if (game && !group.gameIds.includes(game.id)) {
          callbacksRef.current.onAddToGroup(game, group);
        }
        return;
      }
      if (payload.type === "group" && payload.groupId !== group.id) {
        moveKey(groupOrderKey(payload.groupId), groupOrderKey(group.id));
      }
      return;
    }
    if (target.kind === "game") {
      const before = gameOrderKey(target.gameId);
      if (payload.type === "game" && payload.gameId !== target.gameId) {
        moveKey(gameOrderKey(payload.gameId), before);
      } else if (payload.type === "group") {
        moveKey(groupOrderKey(payload.groupId), before);
      }
      return;
    }
    if (target.kind === "end") {
      if (payload.type === "game") moveKey(gameOrderKey(payload.gameId), null);
      if (payload.type === "group") moveKey(groupOrderKey(payload.groupId), null);
    }
  }

  function beginPointerSession(e: React.PointerEvent, payload: LibraryDrag) {
    if (sessionRef.current) return;
    const tile = (e.currentTarget as HTMLElement).getBoundingClientRect();
    sessionRef.current = {
      drag: payload,
      active: false,
      startX: e.clientX,
      startY: e.clientY,
      pointerId: e.pointerId,
      offsetX: e.clientX - tile.left,
      offsetY: e.clientY - tile.top,
      width: tile.width,
    };

    const buildPreview = (x: number, y: number, session: PointerDragSession): DragPreview => {
      if (session.drag.type === "game") {
        const game = gameByIdRef.current.get(session.drag.gameId);
        const title = game?.name ?? "Game";
        const cover = game ? coverSrc(game, coverMapRef.current[game.id]) : null;
        const initial = title.trim().charAt(0).toUpperCase() || "?";
        return {
          x,
          y,
          offsetX: session.offsetX,
          offsetY: session.offsetY,
          width: session.width,
          title,
          cover,
          initial,
        };
      }
      const group = groupByIdRef.current.get(session.drag.groupId);
      const members = (group?.gameIds ?? [])
        .map((id) => gameByIdRef.current.get(id))
        .filter((g): g is Game => Boolean(g))
        .slice(0, 3);
      return {
        x,
        y,
        offsetX: 64,
        offsetY: 36,
        width: 128,
        title: group?.name ?? "Group",
        cover: members[0] ? coverSrc(members[0], coverMapRef.current[members[0].id]) : null,
        initial: (group?.name ?? "?").trim().charAt(0).toUpperCase() || "?",
        stacked: members.map((g) => ({
          cover: coverSrc(g, coverMapRef.current[g.id]),
          initial: g.name.trim().charAt(0).toUpperCase() || "?",
        })),
      };
    };

    const onMove = (ev: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || ev.pointerId !== session.pointerId) return;
      if (!session.active) {
        if (!shouldActivateDrag(session, ev.clientX, ev.clientY)) return;
        session.active = true;
        setDrag(session.drag);
        setPreview(buildPreview(ev.clientX, ev.clientY, session));
        document.body.style.userSelect = "none";
      } else {
        setPreview((prev) =>
          prev
            ? { ...prev, x: ev.clientX, y: ev.clientY }
            : buildPreview(ev.clientX, ev.clientY, session),
        );
      }
      const next = resolveDropTarget(ev.clientX, ev.clientY, session.drag);
      setDropTarget(next);
    };

    const finish = (ev: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || ev.pointerId !== session.pointerId) return;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      document.body.style.userSelect = "";
      const wasActive = session.active;
      const payload = session.drag;
      const target = dropRef.current;
      sessionRef.current = null;
      setDrag(null);
      setDropTarget(null);
      setPreview(null);
      if (wasActive) commitDrop(payload, target);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  const remainder = ungroupedGames.length % cols;
  const ghosts =
    ungroupedGames.length === 0 && groupItems.length === 0
      ? 0
      : remainder === 0
        ? 1
        : cols - remainder;

  if (groupItems.length === 0 && ungroupedGames.length === 0 && !hasShortcuts) {
    return (
      <div className="empty empty-filter">
        <div className="empty-art" aria-hidden>
          <span />
          <span />
          <span />
        </div>
        <h2>{emptyTitle ?? "No games match"}</h2>
        <p>{emptyBody ?? "Try clearing filters or running a rescan."}</p>
      </div>
    );
  }

  const activeKey = drag ? libraryDragKey(drag) : null;
  const dropKey = dropTargetKey(dropTarget);

  const shortcut = (game: Game, index: number, recent = false) => (
    <GameTile key={game.id} game={game} index={index} recent={recent}
      layout={layout} onTogglePin={onTogglePin} coverDataUrl={coverMap[game.id]} groups={groups}
      focusActive={focusKey === `${recent ? "recent" : "game"}:${game.id}`}
      selectMode={selectMode} selected={selectedIds?.has(game.id)}
      onToggleSelect={onToggleSelect} onOpen={onOpen} onLaunch={onLaunch}
      onHide={onHide} onOpenFolder={onOpenFolder} onOpenSaveFolder={onOpenSaveFolder}
      onAddToGroup={onRequestAddToGroup} onCreateGroup={onCreateGroup} />
  );
  const shortcutLayout = layout === "list" ? "library-list" : "game-grid";

  return (
    <div className="library-sections" ref={sectionsRef}>
      {groupItems.length > 0 && (
        <section className="library-section groups-section">
          <h3 className="section-label">Groups</h3>
          <div className={layout === "list" ? "library-list groups-list" : "game-grid groups-grid"}>
            {groupItems.map((item, index) => (
              <div key={item.group.id} className="group-expand-band">
                <GroupTile
                  layout={layout}
                  expanded={item.expanded}
                  group={item.group}
                  members={item.members}
                  coverMap={coverMap}
                  index={index}
                  dropActive={dropKey === `group:${item.group.id}`}
                  dragActive={activeKey === `group:${item.group.id}`}
                  focusActive={focusKey === `group:${item.group.id}`}
                  onPointerDragStart={(e, g) =>
                    beginPointerSession(e, { type: "group", groupId: g.id })
                  }
                  onOpen={() => onExpandedGroupChange(item.expanded ? null : item.group.id)}
                  onRename={onRenameGroup}
                  onDelete={onDeleteGroup}
                  onAddGames={() => onAddGamesToGroup(item.group)}
                />
                {shownId === item.group.id && item.members.map((game, i) => (
                  <GameTile
                    layout={layout}
                    onTogglePin={onTogglePin}
                    key={`${item.group.id}:${game.id}`}
                    game={game}
                    index={item.expanded ? i : item.members.length - 1 - i}
                    coverDataUrl={coverMap[game.id]}
                    groups={groups}
                    inGroup={item.group}
                    closing={!item.expanded}
                    focusActive={focusKey === `member:${game.id}`}
                    selectMode={selectMode}
                    selected={selectedIds?.has(game.id) ?? false}
                    onToggleSelect={onToggleSelect}
                    onOpen={onOpen}
                    onLaunch={onLaunch}
                    onHide={onHide}
                    onOpenFolder={onOpenFolder}
                    onOpenSaveFolder={onOpenSaveFolder}
                    onAddToGroup={onRequestAddToGroup}
                    onCreateGroup={onCreateGroup}
                    onRemoveFromGroup={() => onRemoveFromGroup(item.group, game)}
                  />
                ))}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="library-section games-section">
        {hasShortcuts && <div
          className={`library-shortcuts${split ? " split" : ""}`}
          style={split ? {
            gridTemplateColumns: `repeat(${pinCols}, minmax(0, 1fr)) 1px repeat(${Math.max(1, cols - pinCols)}, minmax(0, 1fr))`,
          } : undefined}
        >
          {pinnedGames.length > 0 && <div className="pinned-games" style={split ? { gridColumn: `span ${pinCols}` } : undefined}>
            <div className="shortcut-heading"><h3 className="section-label">Pinned games</h3></div>
            <div className={shortcutLayout} ref={pinnedOnly ? gamesGridRef : undefined}>
              {pinnedGames.map((game, index) => shortcut(game, index))}
            </div>
          </div>}
          {split && <div className="shortcut-divider" aria-hidden />}
          {recentGame && <div className="recent-game">
            <div className="shortcut-heading"><h3 className="section-label">Recently played</h3></div>
            <div className={shortcutLayout}>{shortcut(recentGame, 0, true)}</div>
          </div>}
        </div>}
        {!pinnedOnly && <>
        {(groupItems.length > 0 || hasShortcuts) && <h3 className="section-label">All games</h3>}
        <div className={layout === "list" ? "library-list" : "game-grid"} ref={gamesGridRef}>
          {visibleRange.from > 0 ? (
            <div
              className="grid-spacer"
              style={{
                gridColumn: "1 / -1",
                height: Math.floor(visibleRange.from / Math.max(1, cols)) * visibleRange.rowH,
              }}
              aria-hidden
            />
          ) : null}
          {ungroupedGames.slice(visibleRange.from, visibleRange.to).map((game, i) => {
            const index = visibleRange.from + i;
            const layoutKey = gameOrderKey(game.id);
            return (
              <GameTile
                layout={layout}
                onTogglePin={onTogglePin}
                key={game.id}
                game={game}
                index={index}
                coverDataUrl={coverMap[game.id]}
                groups={groups}
                dropActive={dropKey === layoutKey}
                dragActive={activeKey === layoutKey}
                focusActive={focusKey === `game:${game.id}`}
                selectMode={selectMode}
                selected={selectedIds?.has(game.id) ?? false}
                onToggleSelect={onToggleSelect}
                onPointerDragStart={(e, g) =>
                  beginPointerSession(e, { type: "game", gameId: g.id })
                }
                onOpen={onOpen}
                onLaunch={onLaunch}

                onHide={onHide}
                onOpenFolder={onOpenFolder}
                onOpenSaveFolder={onOpenSaveFolder}
                onAddToGroup={onRequestAddToGroup}
                onCreateGroup={onCreateGroup}
              />
            );
          })}
          {visibleRange.to < ungroupedGames.length ? (
            <div
              className="grid-spacer"
              style={{
                gridColumn: "1 / -1",
                height:
                  Math.ceil((ungroupedGames.length - visibleRange.to) / Math.max(1, cols)) *
                  visibleRange.rowH,
              }}
              aria-hidden
            />
          ) : null}
          {Array.from({ length: ghosts }, (_, i) => (
            <button
              key={`ghost-${i}`}
              type="button"
              className={`tile-ghost${dropKey === "end" && i === ghosts - 1 ? " drop-target" : ""}`}
              onClick={onAddGame}
              aria-label="Add game"
              title="Add game"
              data-drop-end={i === ghosts - 1 ? "1" : undefined}
            >
              +
            </button>
          ))}
        </div>
        </>}
      </section>

      {preview && (
        <div
          className="drag-float"
          style={{
            width: preview.width,
            transform: `translate3d(${preview.x - preview.offsetX}px, ${preview.y - preview.offsetY}px, 0)`,
          }}
          aria-hidden
        >
          <div className={`cover${preview.stacked ? " group-stack" : ""}`}>
            {preview.stacked && preview.stacked.length > 0 ? (
              <div className="stack-layers">
                {preview.stacked.map((layer, i) => (
                  <div
                    key={i}
                    className={`stack-card stack-card-${i}`}
                    style={{ zIndex: preview.stacked!.length - i }}
                  >
                    {layer.cover ? (
                      <img src={layer.cover} alt="" draggable={false} />
                    ) : (
                      <div className="cover-fallback">{layer.initial}</div>
                    )}
                  </div>
                ))}
              </div>
            ) : preview.cover ? (
              <img src={preview.cover} alt="" draggable={false} />
            ) : (
              <div className="cover-fallback">{preview.initial}</div>
            )}
          </div>
          <div className="tile-title">{preview.title}</div>
        </div>
      )}
    </div>
  );
}
