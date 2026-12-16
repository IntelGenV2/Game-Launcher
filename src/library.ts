import type { Game, LibraryFilter } from "./types";

export function filterLibrary(games: Game[], query: string, status: LibraryFilter, store: LibraryFilter): Game[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return games.filter(game => {
    if (status === "hidden" ? !game.hidden : game.hidden) return false;
    if (status === "favorites" && !game.pinned) return false;
    if (status === "never" && (game.playtimeMinutes > 0 || game.lastPlayedAt)) return false;
    const stores = game.copies?.length ? game.copies.map(c => c.store) : [game.store];
    if (store === "other" ? !stores.some(s => s === "manual" || s === "roblox") : store !== "all" && !stores.some(s => s === store)) return false;
    const text = [game.name, ...(game.tags ?? []), ...(game.genres ?? [])].join(" ").toLocaleLowerCase();
    return words.every(word => text.includes(word));
  });
}
