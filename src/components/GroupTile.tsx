import { useEffect, useRef, useState } from "react";
import { Game, GameGroup } from "../types";
import { CoverImg } from "./CoverImg";
import {
  TileContextMenu,
  type MenuAnchor,
  anchorFromElement,
  anchorFromPoint,
} from "./TileContextMenu";

interface Props {
  layout: "grid" | "list";
  expanded: boolean;
  group: GameGroup;
  members: Game[];
  coverMap: Record<string, string>;
  index: number;
  dropActive?: boolean;
  dragActive?: boolean;
  onPointerDragStart?: (e: React.PointerEvent, group: GameGroup) => void;
  onOpen: () => void;
  onRename: (group: GameGroup) => void;
  onDelete: (group: GameGroup) => void;
  onAddGames?: () => void;
  focusActive?: boolean;
}

export function GroupTile({
  layout,
  expanded,
  group,
  members,
  coverMap,
  index,
  dropActive = false,
  dragActive = false,
  onPointerDragStart,
  onOpen,
  onRename,
  onDelete,
  onAddGames,
  focusActive = false,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const suppressClick = useRef(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const list = layout === "list";
  const covers = members.slice(0, list ? 1 : 3);

  function openMenu(anchor: MenuAnchor | null) {
    if (!anchor) return;
    setMenuAnchor(anchor);
    setMenuOpen(true);
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => {
    if (dragActive) suppressClick.current = true;
    else {
      const t = window.setTimeout(() => {
        suppressClick.current = false;
      }, 40);
      return () => window.clearTimeout(t);
    }
  }, [dragActive]);

  return (
    <div
      className={`tile group-tile${list ? " tile-list" : ""}${expanded ? " group-open" : ""}${dropActive ? " drop-target" : ""}${
        dragActive ? " tile-dragging" : ""
      }${focusActive ? " tile-focused" : ""}${menuOpen ? " menu-open" : ""}`}
      style={{ animationDelay: `${Math.min(index, 24) * 0.02}s` }}
      data-focus-key={`group:${group.id}`}
      data-drop-group={group.id}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        if (!(e.target as HTMLElement).closest(".group-toggle")) return;
        onPointerDragStart?.(e, group);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        openMenu(anchorFromPoint(e.clientX, e.clientY));
      }}
    >
      <div className="cover group-stack" aria-hidden="true">
        {covers.length === 0 && <span className="cover-fallback">{group.name.slice(0, 1)}</span>}
        {covers.map((game, i) => (
          <div key={game.id} className={`stack-card stack-card-${i}`} style={{ zIndex: covers.length - i }}>
            <CoverImg game={game} override={coverMap[game.id]} draggable={false} allowRemote={false} />
          </div>
        ))}
        {!list && <span className="group-count">{expanded ? "Collapse" : members.length}</span>}
      </div>
      <div className="tile-title">{group.name}</div>
      <div className="tile-store">{members.length} {members.length === 1 ? "game" : "games"}</div>
      <button
        className="group-toggle"
        type="button"
        aria-expanded={expanded}
        aria-label={`${expanded ? "Collapse" : "Open"} ${group.name}`}
        onClick={() => { if (!suppressClick.current) onOpen(); }}
      />
      <div className={list ? "tile-list-controls" : "group-corner"}>
        {list && <button type="button" className="btn" onClick={onOpen}>{expanded ? "Collapse" : "Open"}</button>}
        <button
          type="button"
          ref={menuBtnRef}
          className={list ? "btn" : "menu-btn"}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`More options for ${group.name}`}
          onClick={() => menuOpen ? closeMenu() : openMenu(anchorFromElement(menuBtnRef.current))}
        >
          &#8943;
        </button>
      </div>

      <TileContextMenu open={menuOpen} anchor={menuAnchor} onClose={closeMenu}>
        {onAddGames && (
          <button
            type="button"
            onClick={() => {
              onAddGames();
              closeMenu();
            }}
          >
            Add games…
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onRename(group);
            closeMenu();
          }}
        >
          Rename group
        </button>
        <button
          type="button"
          className="danger"
          onClick={() => {
            onDelete(group);
            closeMenu();
          }}
        >
          Delete group
        </button>
      </TileContextMenu>
    </div>
  );
}
