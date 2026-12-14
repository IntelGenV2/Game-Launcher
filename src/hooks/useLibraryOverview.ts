import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import type { LibraryOverview, LibraryStats } from "../types";

export function useLibraryOverview(visible: boolean, stats: LibraryStats, onToast: (text: string, error?: boolean) => void) {
  const [overview, setOverview] = useState<LibraryOverview | null>(null);

  useEffect(() => {
    if (!visible) {
      setOverview(null);
      return;
    }
    let cancelled = false;
    invoke<LibraryOverview>("library_overview")
      .then(data => { if (!cancelled) setOverview(data); })
      .catch(error => { if (!cancelled) onToast(String(error), true); });
    return () => { cancelled = true; };
  }, [visible, stats, onToast]);

  return overview;
}
