use crate::{commands::AppState, launch, minecraft, models::{Game, LaunchStatus}};
use std::sync::atomic::Ordering;
use std::{path::{Path, PathBuf}, thread, time::{Duration, Instant}};
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use tauri::{AppHandle, Emitter, Manager};

pub fn active(state: &AppState) -> bool {
    state.sessions.lock().map(|sessions| sessions.values().any(|s|
        matches!(s.state.as_str(), "launching" | "running")
    )).unwrap_or(true)
}

pub(crate) fn cancel_auto_restore(app: &AppHandle) {
    if let Some(state) = app.try_state::<AppState>() {
        state.hidden_for_play.store(false, Ordering::Relaxed);
    }
}

#[derive(Debug, PartialEq, Eq)]
enum WindowChange {
    Hide,
    Restore,
    Keep,
}

fn window_change(phase: &str, sessions_active: bool, hidden_for_play: bool) -> WindowChange {
    match (phase, sessions_active, hidden_for_play) {
        ("running", true, false) => WindowChange::Hide,
        (_, false, true) => WindowChange::Restore,
        _ => WindowChange::Keep,
    }
}

// Serialize changes with tray and titlebar actions, then check the live session
// list again. A second game might have started while a window change was queued.
fn update_play_window(app: &AppHandle, phase: &'static str) {
    if phase == "launching" { return; }
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let state = handle.state::<AppState>();
        let hidden = state.hidden_for_play.load(Ordering::Relaxed);
        match window_change(phase, active(&state), hidden) {
            WindowChange::Keep => return,
            WindowChange::Restore => return crate::show_main_window(&handle),
            WindowChange::Hide => {}
        }
        let Some(win) = handle.get_webview_window("main") else { return };
        let enabled = state.db.lock().ok().and_then(|db| db.get_settings().ok())
            .and_then(|s| s.hide_on_game_launch).unwrap_or(false);
        if enabled && win.is_visible().unwrap_or(false) && !win.is_minimized().unwrap_or(true)
            && win.hide().is_ok()
        {
            state.hidden_for_play.store(true, Ordering::Relaxed);
        }
    });
}

pub(crate) fn report_status(app: &AppHandle, id: &str, source: &str, phase: &str, message: Option<String>) {
    let status = LaunchStatus { game_id:id.into(), source_id:source.into(), state:phase.into(), message };
    if let Ok(mut sessions) = app.state::<AppState>().sessions.lock() { sessions.insert(id.into(), status.clone()); }
    let _ = app.emit("launch-status", status);
}

pub(crate) fn publish(app: &AppHandle, id: &str, source: &str, phase: &'static str, message: Option<String>) {
    report_status(app, id, source, phase, message);
    update_play_window(app, phase);
}

fn targets(game: &Game) -> (Vec<PathBuf>, Option<PathBuf>) {
    let exact = Path::new(&game.launch_target).is_file().then(|| PathBuf::from(&game.launch_target));
    let roots = game.install_path.as_ref().map(PathBuf::from).filter(|p| p.is_dir()).into_iter().collect();
    (roots, exact)
}

fn is_helper(path: &Path) -> bool {
    let name = path.file_name().unwrap_or_default().to_string_lossy().to_lowercase();
    ["steam.exe", "epicgameslauncher.exe", "galaxyclient.exe", "ubisoftconnect.exe", "eadesktop.exe", "battle.net.exe", "launcher.exe"].contains(&name.as_str())
        || ["crashreport", "crashpad", "unins", "updater", "setup", "easyanticheat", "beservice"].iter().any(|p| name.starts_with(p))
}

fn matches(path: &Path, roots: &[PathBuf], exact: Option<&Path>) -> bool {
    if is_helper(path) { return false; }
    let candidate = path.to_string_lossy().to_lowercase();
    if exact.is_some_and(|p| p.to_string_lossy().to_lowercase() == candidate) { return true; }
    roots.iter().any(|root| {
        let root = root.to_string_lossy().trim_end_matches(['\\','/']).to_lowercase();
        candidate.strip_prefix(&root).is_some_and(|tail| tail.starts_with('\\') || tail.starts_with('/'))
    })
}

fn running(sys: &mut System, roots: &[PathBuf], exact: Option<&Path>) -> bool {
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing().with_exe(UpdateKind::Always));
    sys.processes().values().any(|p| p.exe().is_some_and(|exe| matches(exe, roots, exact)))
}

pub fn start(app: &AppHandle, state: &AppState, id: &str, source_id: Option<&str>) -> Result<Game, String> {
    let _operation = state.operation.lock().map_err(|e| e.to_string())?;
    if state.maintenance.load(std::sync::atomic::Ordering::SeqCst) { return Err("A library restore is ready. Restart the launcher first.".into()); }
    let (display, game) = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let display = db.get_game(id).map_err(|e| e.to_string())?.ok_or("Game not found")?;
        let preferred = source_id.or(display.preferred_copy_id.as_deref());
        let copy = if source_id.is_some() {
            display.copies.iter().find(|c| Some(c.id.as_str()) == source_id && !c.missing)
        } else {
            display.copies.iter().find(|c| Some(c.id.as_str()) == preferred && !c.missing)
                .or_else(|| display.copies.iter().find(|c| c.id == id && !c.missing))
                .or_else(|| display.copies.iter().find(|c| !c.missing))
        }.ok_or("Installation unavailable. Locate the game or rescan your library.")?;
        let game = db.get_game(&copy.id).map_err(|e| e.to_string())?.ok_or("Game copy not found")?;
        (display, game)
    };
    {
        let mut sessions = state.sessions.lock().map_err(|e| e.to_string())?;
        if sessions.get(id).is_some_and(|s| s.state == "launching" || s.state == "running") {
            return Err("This game is already launching or running.".into());
        }
        sessions.insert(id.into(), LaunchStatus { game_id:id.into(), source_id:game.id.clone(), state:"launching".into(), message:None });
    }
    publish(app, id, &game.id, "launching", None);
    // These are launchers or shortcuts. Only the shared client watcher records playtime.
    if minecraft::is_entry(&game) {
        if let Err(error) = launch::launch_game(&game) {
            publish(app, id, &game.id, "failed", Some(error.to_string()));
            return Err(error.to_string());
        }
        publish(app, id, &game.id, "opened", None);
        return Ok(display);
    }
    let (roots, exact) = targets(&game);
    let mut sys = System::new();
    if !running(&mut sys, &roots, exact.as_deref()) {
        if let Err(error) = launch::launch_game(&game) {
            publish(app, id, &game.id, "failed", Some(error.to_string()));
            return Err(error.to_string());
        }
    }
    let app = app.clone();
    let id = id.to_string();
    thread::spawn(move || {
        let deadline = Instant::now() + Duration::from_secs(120);
        while !running(&mut sys, &roots, exact.as_deref()) {
            if Instant::now() >= deadline {
                publish(&app, &id, &game.id, "failed", Some("No game process was detected after two minutes. Check the game path or owning client, then retry.".into()));
                return;
            }
            thread::sleep(Duration::from_secs(1));
        }
        let state = app.state::<AppState>();
        let started = state.db.lock().map_err(|e| e.to_string()).and_then(|db| db.record_launch(&id, &game.id).map_err(|e| e.to_string()));
        if let Err(error) = started { publish(&app, &id, &game.id, "failed", Some(error)); return; }
        publish(&app, &id, &game.id, "running", None);
        let mut absent = 0;
        loop {
            thread::sleep(Duration::from_secs(3));
            if running(&mut sys, &roots, exact.as_deref()) {
                absent = 0;
                if let Ok(db) = state.db.lock() { let _ = db.heartbeat_session(&id); }
            } else {
                absent += 1;
                if absent >= 2 { break; }
            }
        }
        let result = state.db.lock().map_err(|e| e.to_string()).and_then(|db| db.finish_session(&id).map_err(|e| e.to_string()));
        match result {
            Ok(()) => publish(&app, &id, &game.id, "finished", None),
            Err(error) => publish(&app, &id, &game.id, "failed", Some(error)),
        }
    });
    Ok(display)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_playing_hides_and_only_the_last_exit_restores() {
        use WindowChange::*;
        assert_eq!(window_change("launching", true, false), Keep);
        assert_eq!(window_change("opened", false, false), Keep);
        assert_eq!(window_change("running", true, false), Hide);
        assert_eq!(window_change("running", true, true), Keep);
        assert_eq!(window_change("finished", true, true), Keep);
        assert_eq!(window_change("finished", false, true), Restore);
        assert_eq!(window_change("failed", false, true), Restore);
    }

    #[test]
    fn never_reopen_a_window_the_user_put_in_the_tray() {
        assert_eq!(window_change("finished", false, false), WindowChange::Keep);
        assert_eq!(window_change("failed", false, false), WindowChange::Keep);
    }

    #[test]
    fn matches_install_boundaries_and_ignores_helpers() {
        let roots = vec![PathBuf::from(r"C:\Games\Example")];
        assert!(matches(Path::new(r"c:\games\example\bin\game.exe"), &roots, None));
        assert!(!matches(Path::new(r"C:\Games\ExampleTwo\game.exe"), &roots, None));
        assert!(!matches(Path::new(r"C:\Games\Example\CrashReporter.exe"), &roots, None));
        assert!(!matches(Path::new(r"D:\Other\game.exe"), &roots, None));
    }
}
