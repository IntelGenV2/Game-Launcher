//! One clock for all running Minecraft clients, independent of how they were launched.
use crate::{commands::AppState, db::Database, game_watch, models::Game};
use std::{
    collections::HashMap,
    sync::atomic::Ordering,
    thread,
    time::{Duration, Instant},
};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use tauri::{AppHandle, Manager};

// A statistics key, never a launch target. Old launcher sessions keep their original IDs.
pub const ID: &str = "tracked:minecraft";
const POLL: Duration = Duration::from_secs(3);

fn bedrock(exe: &str) -> bool {
    matches!(
        exe,
        "minecraft.windows.exe" | "minecraft.windowsbeta.exe" | "minecraft.windowspreview.exe"
    )
}

fn java(exe: &str) -> bool {
    matches!(exe, "java.exe" | "javaw.exe" | "java" | "javaw")
}

pub fn is_entry(game: &Game) -> bool {
    let exe = game
        .launch_target
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("")
        .trim_matches('"')
        .to_ascii_lowercase();
    let name = game.name.to_ascii_lowercase();
    bedrock(&exe)
        || matches!(
            exe.as_str(),
            "minecraft.exe"
                | "minecraftlauncher.exe"
                | "minecraft launcher.exe"
                | "mcplaceholderstub.exe"
                | "modrinth app.exe"
                | "modrinth.exe"
                | "prismlauncher.exe"
                | "multimc.exe"
        )
        || matches!(
            name.trim(),
            "minecraft"
                | "minecraft launcher"
                | "minecraft: java edition"
                | "minecraft java edition"
                | "minecraft for windows"
                | "minecraft preview"
                | "minecraft: bedrock edition"
                | "modrinth"
                | "modrinth app"
                | "prism launcher"
                | "multimc"
        )
        || game.launch_target.starts_with("minecraft://")
        || (java(&exe) && java_client(game.launch_args.as_deref().unwrap_or("").split_whitespace()))
}

fn java_client<'a>(args: impl IntoIterator<Item = &'a str>) -> bool {
    let (mut client, mut game_dir, mut assets, mut index) = (false, false, false, false);
    let mut next_target = false;
    for arg in args {
        let arg = arg.trim_matches('"');
        if next_target || arg.starts_with("--launchTarget=") {
            let target = arg
                .trim_start_matches("--launchTarget=")
                .to_ascii_lowercase();
            if target.contains("server") {
                return false;
            }
            client |= matches!(
                target.as_str(),
                "forgeclient" | "neoforgeclient" | "fmlclient" | "minecraftclient"
            );
            next_target = false;
            continue;
        }
        match arg {
            "net.minecraft.client.main.Main"
            | "net.minecraft.client.Minecraft"
            | "net.minecraft.launchwrapper.Launch"
            | "org.prismlauncher.EntryPoint"
            | "org.multimc.EntryPoint"
            | "net.fabricmc.loader.impl.launch.knot.KnotClient"
            | "net.fabricmc.loader.launch.knot.KnotClient"
            | "org.quiltmc.loader.impl.launch.knot.KnotClient" => client = true,
            "--launchTarget" => next_target = true,
            "--gameDir" => game_dir = true,
            "--assetsDir" => assets = true,
            "--assetIndex" => index = true,
            "--nogui" | "nogui" => return false,
            _ if arg.starts_with("net.minecraft.server.")
                || arg.ends_with(".KnotServer")
                || arg.ends_with(".ServerTweaker")
                || arg.ends_with(".FMLServerTweaker") =>
            {
                return false
            }
            _ => {}
        }
    }
    client || (game_dir && assets && index)
}

#[derive(Default)]
struct Clients {
    processes: System,
    known: HashMap<(Pid, u64), bool>,
}

impl Clients {
    fn running(&mut self) -> bool {
        self.processes.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing(),
        );
        let mut pending = Vec::new();
        self.known.retain(|(pid, start), _| {
            self.processes
                .process(*pid)
                .is_some_and(|p| p.start_time() == *start)
        });
        for process in self.processes.processes().values() {
            let exe = process.name().to_string_lossy().to_ascii_lowercase();
            // Minecraft.exe itself is also the name of the Xbox launcher.
            if bedrock(&exe) {
                return true;
            }
            if java(&exe)
                && !self
                    .known
                    .contains_key(&(process.pid(), process.start_time()))
            {
                pending.push(process.pid());
            }
        }
        if !pending.is_empty() {
            // Arguments may include account tokens. Read only new JVMs, keep just the
            // classification, then drop this temporary process list without logging it.
            let mut details = System::new();
            details.refresh_processes_specifics(
                ProcessesToUpdate::Some(&pending),
                true,
                ProcessRefreshKind::nothing().with_cmd(UpdateKind::Always),
            );
            for process in details.processes().values() {
                if !process.cmd().is_empty()
                    && java(&process.name().to_string_lossy().to_ascii_lowercase())
                {
                    let client = java_client(process.cmd().iter().filter_map(|arg| arg.to_str()));
                    self.known
                        .insert((process.pid(), process.start_time()), client);
                }
            }
        }
        self.known.values().any(|playing| *playing)
    }
}

#[derive(Default)]
pub(crate) struct Clock {
    last_seen: Option<Instant>,
}

impl Clock {
    pub(crate) fn observe(
        &mut self,
        db: &Database,
        running: bool,
        now: Instant,
    ) -> anyhow::Result<Option<&'static str>> {
        if let Some(last) = self.last_seen {
            let gap = now.duration_since(last);
            // Allow one missed poll. Close at the last heartbeat after sleep or suspension.
            if gap > POLL * 5 || (!running && gap >= POLL * 2) {
                db.finish_session(ID)?;
                self.last_seen = None;
                if !running {
                    return Ok(Some("finished"));
                }
            }
        }
        if !running {
            return Ok(None);
        }
        let starting = self.last_seen.is_none();
        if starting {
            db.record_launch(ID, ID)?;
        } else {
            db.heartbeat_session(ID)?;
        }
        self.last_seen = Some(now);
        Ok(starting.then_some("running"))
    }
}

pub fn watch(app: AppHandle) {
    thread::spawn(move || {
        let mut clients = Clients::default();
        let mut clock = Clock::default();
        let mut first_poll = true;
        loop {
            let running = clients.running();
            if running || clock.last_seen.is_some() {
                let state = app.state::<AppState>();
                let Ok(_operation) = state.operation.lock() else {
                    break;
                };
                if state.maintenance.load(Ordering::SeqCst) {
                    break;
                }
                let result = {
                    let Ok(db) = state.db.lock() else { break };
                    clock.observe(&db, running, Instant::now())
                };
                match result {
                    // Opening CartSlotter during an existing game is deliberate.
                    // Track that session without immediately hiding the new window.
                    Ok(Some("running")) if first_poll => game_watch::report_status(&app, ID, ID, "running", None),
                    Ok(Some(phase)) => game_watch::publish(&app, ID, ID, phase, None),
                    Err(error) => eprintln!("Could not save Minecraft playtime: {error}"),
                    Ok(None) => {}
                }
            }
            first_poll = false;
            thread::sleep(POLL);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn java_game_signatures() {
        for main in [
            "net.minecraft.client.main.Main",
            "net.fabricmc.loader.impl.launch.knot.KnotClient",
            "org.prismlauncher.EntryPoint",
            "org.multimc.EntryPoint",
            "org.quiltmc.loader.impl.launch.knot.KnotClient",
            "net.minecraft.launchwrapper.Launch",
        ] {
            assert!(java_client(["javaw.exe", "-cp", "libraries", main]));
        }
        assert!(java_client(["java", "--launchTarget", "forgeclient"]));
        assert!(java_client(["java", "--launchTarget=neoforgeclient"]));
        assert!(java_client([
            "java",
            "custom.Main",
            "--assetsDir",
            "assets",
            "--assetIndex",
            "22",
            "--gameDir",
            "world"
        ]));
    }

    #[test]
    fn ignores_launchers_servers_and_other_jvms() {
        for exe in [
            "minecraft.exe",
            "minecraftlauncher.exe",
            "mcplaceholderstub.exe",
            "prismlauncher.exe",
            "modrinth app.exe",
            "bedrock_server.exe",
        ] {
            assert!(!java(exe) && !bedrock(exe));
        }
        assert!(bedrock("minecraft.windows.exe"));
        assert!(!java_client([
            "java",
            "-jar",
            "minecraft-server.jar",
            "nogui"
        ]));
        assert!(!java_client([
            "java",
            "net.minecraft.launchwrapper.Launch",
            "--launchTarget",
            "forgeserver"
        ]));
        assert!(!java_client([
            "java",
            "-cp",
            "minecraft.jar",
            "com.example.App"
        ]));
        assert!(!java_client(["java", "org.prismlauncher.JavaCheck"]));
        assert!(!java_client([
            "java",
            "net.fabricmc.loader.impl.launch.knot.KnotServer"
        ]));
    }
}
