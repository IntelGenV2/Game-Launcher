import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog, save } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import {
  AppSettings,
  AppearancePrefs,
  CORNER_OPTIONS,
  CoverCorners,
  CoverShape,
  DEFAULT_THEME,
  DENSITY_OPTIONS,
  GridDensity,
  SHAPE_OPTIONS,
  THEME_OPTIONS,
  ThemeId,
  appearanceFromSettings,
} from "../types";
import { useEffect, useState, type CSSProperties } from "react";
import { BackupControls } from "./BackupControls";
import { DEFAULT_UI_VOLUME, getUiVolume, playConfirm, previewUiVolume, saveUiVolume } from "../sounds";

interface Props {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (settings: AppSettings) => Promise<void>;
  onPreviewAppearance: (prefs: AppearancePrefs) => void;
  onResetArt: (custom: boolean) => Promise<void>;
  onResetStats: () => Promise<void>;
}

type Section = "appearance" | "library" | "covers" | "system" | "updates" | "reset";

type UpdateStatus =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "upToDate" }
  | { kind: "available"; version: string; notes: string | null }
  | { kind: "downloading"; percent: number | null }
  | { kind: "restarting" }
  | { kind: "error"; message: string };

const DOWNLOAD_PAGE = "https://github.com/IntelGenV2/Game-Launcher/releases/latest";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "appearance", label: "Appearance" },
  { id: "library", label: "Library" },
  { id: "covers", label: "Covers" },
  { id: "system", label: "System" },
  { id: "updates", label: "Updates" },
  { id: "reset", label: "Reset" },
];

type ScaleRowProps = {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  format: (value: number) => string;
  onPreview: (value: number) => void;
  onSlide?: (value: number) => void;
};

function ScaleRow({ id, label, value, min, max, step, defaultValue, format, onPreview, onSlide }: ScaleRowProps) {
  const progress = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return (
    <div className="field field-scale-row" data-silent={id === "ui-volume" ? "" : undefined}>
      <label htmlFor={id}>{label} <span className="hint-inline">{format(value)}</span></label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        style={{ "--progress": progress * 100 + "%" } as CSSProperties}
        onChange={e => (onSlide ?? onPreview)(e.currentTarget.valueAsNumber)}
        ref={input => {
          if (!input || !onSlide) return;
          // Wait for release or a key step before zooming the UI under the pointer.
          const commit = () => onPreview(input.valueAsNumber);
          input.addEventListener("change", commit);
          return () => input.removeEventListener("change", commit);
        }}
      />
      <button type="button" className="btn scale-reset"
        aria-label={"Reset " + label + " to " + format(defaultValue)}
        disabled={value === defaultValue} onClick={() => onPreview(defaultValue)}>
        Reset
      </button>
    </div>
  );
}

export function SettingsModal({
  open,
  settings,
  onClose,
  onSave,
  onPreviewAppearance,
  onResetArt,
  onResetStats,
}: Props) {
  const [section, setSection] = useState<Section>("appearance");
  const [apiKey, setApiKey] = useState(settings.steamGridDbApiKey ?? "");
  const [twitchClientId, setTwitchClientId] = useState(settings.twitchClientId ?? "");
  const [twitchClientSecret, setTwitchClientSecret] = useState(settings.twitchClientSecret ?? "");
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME);
  const [uiScale, setUiScale] = useState(100);
  const [cardScale, setCardScale] = useState(1);
  const [volume, setVolume] = useState(getUiVolume);
  const [showTitles, setShowTitles] = useState(true);
  const [showStoreLabels, setShowStoreLabels] = useState(true);
  const [gridDensity, setGridDensity] = useState<GridDensity>("normal");
  const [coverCorners, setCoverCorners] = useState<CoverCorners>("soft");
  const [coverShape, setCoverShape] = useState<CoverShape>("portrait");
  const [reduceMotion, setReduceMotion] = useState(false);
  const [playStartupIntro, setPlayStartupIntro] = useState(true);
  const [startWithWindows, setStartWithWindows] = useState(false);
  const [closeToTray, setCloseToTray] = useState(false);
  const [hideOnGameLaunch, setHideOnGameLaunch] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [automaticBackups, setAutomaticBackups] = useState(true);
  const [saving, setSaving] = useState(false);
  const [appVersion, setAppVersion] = useState<string>("…");
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ kind: "idle" });
  const [pendingUpdate, setPendingUpdate] = useState<Awaited<ReturnType<typeof check>>>(null);
  const [sysBusy, setSysBusy] = useState<string | null>(null);
  const [sysMsg, setSysMsg] = useState<string | null>(null);

  function currentPrefs(): AppearancePrefs {
    return {
      theme,
      uiScale,
      cardScale,
      showTitles,
      showStoreLabels,
      gridDensity,
      coverCorners,
      coverShape,
      reduceMotion,
    };
  }

  function loadFromSettings(s: AppSettings) {
    const a = appearanceFromSettings(s);
    setApiKey(s.steamGridDbApiKey ?? "");
    setTwitchClientId(s.twitchClientId ?? "");
    setTwitchClientSecret(s.twitchClientSecret ?? "");
    setTheme(a.theme);
    setUiScale(a.uiScale);
    setCardScale(a.cardScale);
    setShowTitles(a.showTitles !== false);
    setShowStoreLabels(a.showStoreLabels !== false);
    setGridDensity(a.gridDensity ?? "normal");
    setCoverCorners(a.coverCorners ?? "soft");
    setCoverShape(a.coverShape ?? "portrait");
    setReduceMotion(a.reduceMotion === true);
    setPlayStartupIntro(s.playStartupIntro !== false);
    setStartWithWindows(s.startWithWindows === true);
    setCloseToTray(s.closeToTray === true);
    setHideOnGameLaunch(s.hideOnGameLaunch === true);
    setShowTools(s.showTools === true);
    setAutomaticBackups(s.automaticBackups !== false);
    setSysMsg(null);
  }

  useEffect(() => {
    if (open) {
      loadFromSettings(settings);
      setVolume(getUiVolume());
      setUpdateStatus({ kind: "idle" });
      setPendingUpdate(null);
      setSection("appearance");
      getVersion()
        .then(setAppVersion)
        .catch(() => setAppVersion("unknown"));
      return () => previewUiVolume(null);
    }
  }, [open, settings]);

  if (!open) return null;

  async function handleCheckUpdate() {
    setUpdateStatus({ kind: "checking" });
    setPendingUpdate(null);
    try {
      const update = await check();
      if (!update) {
        setUpdateStatus({ kind: "upToDate" });
        return;
      }
      setPendingUpdate(update);
      setUpdateStatus({
        kind: "available",
        version: update.version,
        notes: update.body ?? null,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setUpdateStatus({
        kind: "error",
        message:
          message.includes("Could not fetch") || message.includes("error sending request")
            ? "Could not reach GitHub Releases. Check your connection, or try again later."
            : message,
      });
    }
  }

  async function handleInstallUpdate() {
    if (!pendingUpdate) return;
    setUpdateStatus({ kind: "downloading", percent: 0 });
    try {
      let downloaded = 0;
      let total: number | null = null;
      await pendingUpdate.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? null;
          setUpdateStatus({ kind: "downloading", percent: total ? 0 : null });
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          if (total && total > 0) {
            setUpdateStatus({
              kind: "downloading",
              percent: Math.min(99, Math.round((downloaded / total) * 100)),
            });
          }
        } else if (event.event === "Finished") {
          setUpdateStatus({ kind: "downloading", percent: 100 });
        }
      });
      setUpdateStatus({ kind: "restarting" });
      await relaunch();
    } catch (e) {
      setUpdateStatus({
        kind: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }

  const busy =
    updateStatus.kind === "checking" ||
    updateStatus.kind === "downloading" ||
    updateStatus.kind === "restarting";

  function preview(patch: Partial<AppearancePrefs>) {
    const next = { ...currentPrefs(), ...patch };
    if (patch.theme) setTheme(patch.theme);
    if (patch.uiScale != null) setUiScale(patch.uiScale);
    if (patch.cardScale != null) setCardScale(patch.cardScale);
    if (patch.showTitles != null) setShowTitles(patch.showTitles);
    if (patch.showStoreLabels != null) setShowStoreLabels(patch.showStoreLabels);
    if (patch.gridDensity) setGridDensity(patch.gridDensity);
    if (patch.coverCorners) setCoverCorners(patch.coverCorners);
    if (patch.coverShape) setCoverShape(patch.coverShape);
    if (patch.reduceMotion != null) setReduceMotion(patch.reduceMotion);
    onPreviewAppearance(next);
  }

  function cancelAndClose() {
    onPreviewAppearance(appearanceFromSettings(settings));
    onClose();
  }

  return (
    <div className="settings-backdrop" onClick={cancelAndClose}>
      <div
        className="settings-panel settings-panel-wide preferences-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
      >
        <h2>Settings</h2>
        <div className="settings-layout">
          <nav className="settings-nav" aria-label="Settings sections">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`settings-nav-btn${section === s.id ? " active" : ""}`}
                onClick={() => setSection(s.id)}
              >
                {s.label}
              </button>
            ))}
          </nav>

          <div className="settings-body" key={section}>
            {section === "appearance" && (
              <>
                <div className="field">
                  <label>Theme</label>
                  <div className="theme-grid">
                    {THEME_OPTIONS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`theme-swatch${theme === t.id ? " active" : ""}`}
                        data-theme-preview={t.id}
                        aria-pressed={theme === t.id}
                        onClick={() => preview({ theme: t.id })}
                      >
                        <span className="theme-dot" data-theme={t.id} />
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                <ScaleRow
                  id="ui-scale" label="UI scale" value={uiScale}
                  min={85} max={125} step={5} defaultValue={100}
                  format={n => n + "%"}
                  onSlide={setUiScale} onPreview={value => preview({ uiScale: value })}
                />
                <ScaleRow
                  id="card-scale" label="Card scale" value={cardScale}
                  min={0.7} max={1.4} step={0.05} defaultValue={1}
                  format={n => n.toFixed(2) + "×"}
                  onPreview={value => preview({ cardScale: value })}
                />
                <ScaleRow
                  id="ui-volume" label="UI sounds" value={volume}
                  min={0} max={100} step={1} defaultValue={DEFAULT_UI_VOLUME}
                  format={n => n + "%"}
                  onSlide={setVolume}
                  onPreview={value => {
                    setVolume(value);
                    previewUiVolume(value);
                    if (value > 0) playConfirm();
                  }}
                />
                <div className="field">
                  <label>Grid density</label>
                  <div className="chip-row">
                    {DENSITY_OPTIONS.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className={`chip-btn${gridDensity === d.id ? " active" : ""}`}
                        aria-pressed={gridDensity === d.id}
                        onClick={() => preview({ gridDensity: d.id })}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label>Cover shape</label>
                  <div className="chip-row">
                    {SHAPE_OPTIONS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={`chip-btn${coverShape === s.id ? " active" : ""}`}
                        onClick={() => preview({ coverShape: s.id })}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label>Cover corners</label>
                  <div className="chip-row">
                    {CORNER_OPTIONS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={`chip-btn${coverCorners === c.id ? " active" : ""}`}
                        onClick={() => preview({ coverCorners: c.id })}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field toggle-stack">
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={showTitles}
                      onChange={(e) => preview({ showTitles: e.target.checked })}
                    />
                    Show game titles
                  </label>
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={showStoreLabels}
                      onChange={(e) => preview({ showStoreLabels: e.target.checked })}
                    />
                    Show store labels
                  </label>
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={playStartupIntro}
                      onChange={(e) => setPlayStartupIntro(e.target.checked)}
                    />
                    Play startup animation
                  </label>
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={reduceMotion}
                      onChange={(e) => preview({ reduceMotion: e.target.checked })}
                    />
                    Reduce motion
                  </label>
                </div>
              </>
            )}

            {section === "library" && (
              <>
                <BackupControls />
                <label className="toggle-row"><input type="checkbox" checked={automaticBackups} onChange={event => setAutomaticBackups(event.target.checked)} />Daily local library backup</label>
                <p className="hint">Keeps the latest seven daily backups while the launcher is open. Click Save to apply.</p>
                <div className="field">
                  <label>Export</label>
                  <button
                    type="button"
                    className="btn"
                    disabled={!!sysBusy}
                    onClick={async () => {
                      const dest = await save({
                        defaultPath: "Studio 256 Game Launcher-export.zip",
                        filters: [{ name: "Zip", extensions: ["zip"] }],
                      });
                      if (!dest || typeof dest !== "string") return;
                      setSysBusy("backup");
                      setSysMsg(null);
                      try {
                        await invoke("export_backup", { dest });
                        setSysMsg("Export saved.");
                      } catch (e) {
                        setSysMsg(String(e));
                      } finally {
                        setSysBusy(null);
                      }
                    }}
                  >
                    {sysBusy === "backup" ? "Exporting…" : "Export library zip"}
                  </button>
                </div>
                <div className="field">
                  <label>Import from Playnite</label>
                  <div className="path-row">
                    <button
                      type="button"
                      className="btn"
                      disabled={!!sysBusy}
                      onClick={async () => {
                        const suggested = await invoke<string | null>("default_playnite_path").catch(() => null);
                        const picked = await openDialog({
                          directory: true,
                          defaultPath: suggested ?? undefined,
                          title: "Select Playnite data folder or export",
                        });
                        if (!picked || typeof picked !== "string") return;
                        setSysBusy("playnite");
                        setSysMsg(null);
                        try {
                          const r = await invoke<{ updated: number; added: number; skipped: number }>(
                            "import_playnite",
                            { path: picked },
                          );
                          setSysMsg(`Playnite import: ${r.updated} updated, ${r.added} added, ${r.skipped} skipped.`);
                        } catch (e) {
                          setSysMsg(String(e));
                        } finally {
                          setSysBusy(null);
                        }
                      }}
                    >
                      {sysBusy === "playnite" ? "Importing…" : "Choose Playnite folder"}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={!!sysBusy}
                      onClick={async () => {
                        const picked = await openDialog({
                          multiple: false,
                          filters: [{ name: "Playnite export", extensions: ["yaml", "yml", "json"] }],
                        });
                        if (!picked || typeof picked !== "string") return;
                        setSysBusy("playnite");
                        setSysMsg(null);
                        try {
                          const r = await invoke<{ updated: number; added: number; skipped: number }>(
                            "import_playnite",
                            { path: picked },
                          );
                          setSysMsg(`Playnite import: ${r.updated} updated, ${r.added} added, ${r.skipped} skipped.`);
                        } catch (e) {
                          setSysMsg(String(e));
                        } finally {
                          setSysBusy(null);
                        }
                      }}
                    >
                      YAML / JSON file
                    </button>
                  </div>
                </div>
                {sysMsg && <p className="hint">{sysMsg}</p>}
              </>
            )}

            {section === "covers" && (
              <>
                <p className="settings-lead">
                  Artwork is found automatically when you scan your games. To change a cover,
                  open the game and choose Edit → Cover art. Your custom artwork is kept when refreshing downloads.
                </p>
                <div className="field artwork-actions">
                  <label>Cover art</label>
                  <button
                    type="button"
                    className="btn"
                    disabled={!!sysBusy}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          "Refresh downloaded artwork? Custom covers will be kept.",
                        )
                      ) {
                        return;
                      }
                      setSysBusy("reset-art");
                      setSysMsg(null);
                      try {
                        await onResetArt(false);
                        setSysMsg("Refreshing downloaded artwork. Custom covers kept.");
                      } catch (e) {
                        setSysMsg(String(e));
                      } finally {
                        setSysBusy(null);
                      }
                    }}
                  >
                    {sysBusy === "reset-art" ? "Refreshing…" : "Refresh downloaded artwork"}
                  </button>
                  <button type="button" className="btn btn-danger" disabled={!!sysBusy} onClick={async () => {
                    if (!window.confirm("Delete your custom covers? Downloaded artwork stays. A recovery backup is saved first.")) return;
                    setSysBusy("custom-art"); setSysMsg(null);
                    try { await onResetArt(true); setSysMsg("Custom artwork removed. Recovery backup saved in the backup folder."); }
                    catch (error) { setSysMsg(String(error)); }
                    finally { setSysBusy(null); }
                  }}>{sysBusy === "custom-art" ? "Removing…" : "Delete custom artwork"}</button>
                </div>
                {sysMsg && <p className="hint" role="status">{sysMsg}</p>}
                <details className="advanced-providers"><summary>Advanced artwork providers</summary>
                <p className="hint">Optional providers can fill gaps in your artwork. Basic artwork works without these credentials.</p>
                <div className="field">
                  <label htmlFor="twitch-id">Twitch Client ID (IGDB)</label>
                  <input
                    id="twitch-id"
                    type="password"
                    value={twitchClientId}
                    onChange={(e) => setTwitchClientId(e.target.value)}
                    placeholder="Optional"
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label htmlFor="twitch-secret">Twitch Client Secret</label>
                  <input
                    id="twitch-secret"
                    type="password"
                    value={twitchClientSecret}
                    onChange={(e) => setTwitchClientSecret(e.target.value)}
                    placeholder="Optional"
                    autoComplete="off"
                  />
                  <span className="hint">
                    Free app at dev.twitch.tv/console/apps. Enable IGDB in the Twitch app settings.
                  </span>
                  <button
                    type="button"
                    className="linkish"
                    onClick={() => void openUrl("https://dev.twitch.tv/console/apps")}
                  >
                    Open Twitch developer console
                  </button>
                </div>
                <div className="field">
                  <label htmlFor="sgdb">SteamGridDB API key</label>
                  <input
                    id="sgdb"
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Optional"
                    autoComplete="off"
                  />
                  <span className="hint">Community grids when Steam/IGDB miss. steamgriddb.com/profile/preferences/api</span>
                </div>
                </details>
              </>
            )}

            {section === "system" && (
              <>
                <p className="settings-lead">Startup and tray</p>
                <div className="field toggle-stack">
                  <label className="toggle-row"><input type="checkbox" checked={showTools} onChange={event => setShowTools(event.target.checked)} />Show System in navigation</label>
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={startWithWindows}
                      onChange={(e) => setStartWithWindows(e.target.checked)}
                    />
                    Start with Windows
                  </label>
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={closeToTray}
                      onChange={(e) => setCloseToTray(e.target.checked)}
                    />
                    Close to tray instead of quitting
                  </label>
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={hideOnGameLaunch}
                      onChange={(e) => setHideOnGameLaunch(e.target.checked)}
                    />
                    Hide launcher while playing
                  </label>
                  <span className="hint">
                    Studio 256 hides in the tray and returns when the last game exits.
                    For Minecraft, Modrinth or Prism can stay open.
                  </span>
                </div>
              </>
            )}

            {section === "updates" && (
              <>
                <p className="settings-lead">Check GitHub Releases for a newer launcher build.</p>
                <div className="field update-field">
                  <div className="update-row">
                    <span className="update-version">Installed version {appVersion}</span>
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => void handleCheckUpdate()}
                    >
                      {updateStatus.kind === "checking" ? "Checking…" : "Check for updates"}
                    </button>
                  </div>
                  {updateStatus.kind === "upToDate" && (
                    <span className="hint update-ok">You’re on the latest version.</span>
                  )}
                  {updateStatus.kind === "available" && (
                    <div className="update-available">
                      <span className="hint update-ok">
                        Version {updateStatus.version} is available
                        {updateStatus.notes ? ` — ${updateStatus.notes}` : ""}.
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy}
                        onClick={() => void handleInstallUpdate()}
                      >
                        Download &amp; install
                      </button>
                    </div>
                  )}
                  {updateStatus.kind === "downloading" && (
                    <span className="hint">
                      Downloading update
                      {updateStatus.percent != null ? ` (${updateStatus.percent}%)` : "…"}
                    </span>
                  )}
                  {updateStatus.kind === "restarting" && (
                    <span className="hint">Update installed — restarting…</span>
                  )}
                  {updateStatus.kind === "error" && (
                    <span className="hint update-error">{updateStatus.message}</span>
                  )}
                  <button
                    type="button"
                    className="linkish"
                    onClick={() => void openUrl(DOWNLOAD_PAGE)}
                  >
                    Open latest release on GitHub
                  </button>
                </div>
              </>
            )}

            {section === "reset" && (
              <>
                <div className="field">
                  <label>Stats</label>
                  <button
                    type="button"
                    className="btn"
                    disabled={!!sysBusy}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          "Reset all playtime, last played, and session history? Your games stay in the library.",
                        )
                      ) {
                        return;
                      }
                      setSysBusy("reset-stats");
                      setSysMsg(null);
                      try {
                        await onResetStats();
                        setSysMsg("Playtime and sessions cleared.");
                      } catch (e) {
                        setSysMsg(String(e));
                      } finally {
                        setSysBusy(null);
                      }
                    }}
                  >
                    {sysBusy === "reset-stats" ? "Resetting…" : "Reset stats"}
                  </button>
                </div>
                <div className="field">
                  <label>Whole app</label>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={!!sysBusy}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          "Reset the app? This deletes your library, settings, groups, and covers. The launcher will restart empty.",
                        )
                      ) {
                        return;
                      }
                      setSysBusy("reset-app");
                      try {
                        await invoke("reset_app");
                        await relaunch();
                      } catch (e) {
                        setSysBusy(null);
                        setSysMsg(String(e));
                      }
                    }}
                  >
                    {sysBusy === "reset-app" ? "Restarting…" : "Reset app"}
                  </button>
                </div>
                {sysMsg && <p className="hint">{sysMsg}</p>}
              </>
            )}
          </div>
        </div>

        <div className="settings-actions">
          <button type="button" className="btn" data-dismiss onClick={cancelAndClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await onSave({
                  ...settings,
                  steamGridDbApiKey: apiKey.trim() || null,
                  twitchClientId: twitchClientId.trim() || null,
                  twitchClientSecret: twitchClientSecret.trim() || null,
                  ...currentPrefs(),
                  playStartupIntro,
                  startWithWindows,
                  closeToTray,
                  startInBackground: false,
                  hideOnGameLaunch,
                  showTools,
                  automaticBackups,
                });
                saveUiVolume(volume);
                onClose();
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
