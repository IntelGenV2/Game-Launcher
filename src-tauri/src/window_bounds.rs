use tauri::{LogicalSize, Manager, PhysicalPosition, PhysicalRect, PhysicalSize, WebviewWindow};
use tauri_plugin_window_state::{StateFlags, WindowExt};

// Fullscreen belongs to Big Picture. Startup visibility belongs to the tray setting.
const BOUNDS: StateFlags = StateFlags::POSITION.union(StateFlags::SIZE);
pub const DESKTOP_STATE: StateFlags = BOUNDS.union(StateFlags::MAXIMIZED);

type Bounds = PhysicalRect<i32, u32>;

fn fit(mut window: Bounds, work: Bounds, default: PhysicalSize<u32>) -> Bounds {
    let oversized = window.size.width > work.size.width
        || window.size.height > work.size.height
        || window.size == work.size;
    if oversized {
        window.size.width = default.width.min(work.size.width);
        window.size.height = default.height.min(work.size.height);
    }
    let dx = (work.size.width - window.size.width) as i32;
    let dy = (work.size.height - window.size.height) as i32;
    let origin = work.position;
    window.position = if oversized {
        PhysicalPosition::new(origin.x + dx / 2, origin.y + dy / 2)
    } else {
        PhysicalPosition::new(
            window.position.x.clamp(origin.x, origin.x + dx),
            window.position.y.clamp(origin.y, origin.y + dy),
        )
    };
    window
}

#[cfg(windows)]
fn use_webview_corners(window: &WebviewWindow) {
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND,
    };

    // The transparent webview clips the entire UI once, including full-window overlays.
    // Keep the native edges rectangular so DWM cannot add a second corner contour.
    if let Ok(hwnd) = window.hwnd() {
        let preference = DWMWCP_DONOTROUND;
        // SAFETY: the live window owns hwnd and the typed preference outlives the call.
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                std::ptr::addr_of!(preference).cast(),
                std::mem::size_of_val(&preference) as u32,
            );
        }
    }
}

pub fn restore(window: &WebviewWindow) -> tauri::Result<()> {
    #[cfg(windows)]
    use_webview_corners(window);

    // Repair the normal rectangle before maximizing, so Restore always has usable edges.
    window.restore_state(BOUNDS)?;
    if let Some(monitor) = window.current_monitor()? {
        let work = *monitor.work_area();
        let scale = monitor.scale_factor();
        let config = window
            .config()
            .app
            .windows
            .iter()
            .find(|c| c.label == window.label());
        let Some(config) = config else {
            return window.restore_state(StateFlags::MAXIMIZED);
        };
        let minimum = LogicalSize::new(
            config.min_width.unwrap_or_default(),
            config.min_height.unwrap_or_default(),
        )
        .to_physical::<u32>(scale);
        // Leave a margin even when a large Windows scale makes 1280 x 800 too big.
        let limit = PhysicalSize::new(
            work.size.width.saturating_sub(32).max(1),
            work.size.height.saturating_sub(32).max(1),
        );
        let minimum = PhysicalSize::new(
            minimum.width.min(limit.width),
            minimum.height.min(limit.height),
        );
        window.set_min_size(Some(minimum))?;
        let preferred = LogicalSize::new(config.width, config.height).to_physical::<u32>(scale);
        let default = PhysicalSize::new(
            preferred.width.clamp(minimum.width, limit.width),
            preferred.height.clamp(minimum.height, limit.height),
        );
        let saved = Bounds {
            position: window.outer_position()?,
            size: window.outer_size()?,
        };
        let target = fit(saved, work, default);
        if saved.size != target.size {
            window.set_size(target.size)?;
        }
        if saved.position != target.position {
            window.set_position(target.position)?;
        }
    }
    window.restore_state(StateFlags::MAXIMIZED)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(x: i32, y: i32, width: u32, height: u32) -> Bounds {
        Bounds {
            position: PhysicalPosition::new(x, y),
            size: PhysicalSize::new(width, height),
        }
    }

    fn assert_bounds(actual: Bounds, expected: Bounds) {
        assert_eq!(actual.position, expected.position);
        assert_eq!(actual.size, expected.size);
    }

    #[test]
    fn restores_an_oversized_desktop_window_above_the_taskbar() {
        let work = rect(0, 0, 2560, 1032);
        let default = PhysicalSize::new(1280, 800);
        let target = rect(640, 116, 1280, 800);
        assert_bounds(fit(rect(-11, 2, 2560, 1080), work, default), target);
        assert_bounds(fit(work, work, default), target);
    }

    #[test]
    fn keeps_normal_sizes_and_respects_a_secondary_monitors_origin() {
        let work = rect(-1920, 32, 1920, 1048);
        let default = PhysicalSize::new(1280, 800);
        let valid = rect(-1760, 80, 1000, 650);
        assert_bounds(fit(valid, work, default), valid);
        assert_bounds(
            fit(rect(-2100, -80, 1000, 650), work, default),
            rect(-1920, 32, 1000, 650),
        );
    }
}
