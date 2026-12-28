fn prepend_mingw_bin_if_present(mingw_bin: std::path::PathBuf) -> bool {
  if mingw_bin.join("windres.exe").is_file() {
    let current_path = std::env::var_os("PATH").unwrap_or_default();
    let mut paths = vec![mingw_bin];
    paths.extend(std::env::split_paths(&current_path));
    if let Ok(joined) = std::env::join_paths(paths) {
      unsafe {
        std::env::set_var("PATH", joined);
      }
    }
    return true;
  }
  false
}

fn prepend_winlibs_to_path_if_present() {
  if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
    let packages_dir = std::path::PathBuf::from(local_app_data)
      .join("Microsoft")
      .join("WinGet")
      .join("Packages");

    if let Ok(entries) = std::fs::read_dir(&packages_dir) {
      for entry in entries.flatten() {
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        if name_str.starts_with("BrechtSanders.WinLibs") {
          let mingw_bin = entry.path().join("mingw64").join("bin");
          if prepend_mingw_bin_if_present(mingw_bin) {
            return;
          }
        }
      }
    }
  }

  let _ = prepend_mingw_bin_if_present(std::path::PathBuf::from(r"C:\mingw64\bin"));
}

fn main() {
  prepend_winlibs_to_path_if_present();

  tauri_build::try_build(
    tauri_build::Attributes::new().app_manifest(
      tauri_build::AppManifest::new().commands(&[
        "ytm_report_state",
        "ytm_report_innertube",
        "ytm_report_audio_levels",
        "ytm_control",
        "ytm_toggle_window",
        "ytm_get_state",
        "ytm_navigate",
        "widget_toggle_mode",
        "widget_hide",
        "main_show",
        "taskbar_hover_enter",
        "taskbar_hover_leave",
        "taskbar_hover_pin",
        "taskbar_bar_toggle",
        "media_keys_set_enabled",
        "media_keys_rebind",
        "custom_hotkeys_apply",
        "lyrics_overlay_set_visible",
        "lyrics_overlay_set_click_through",
        "lyrics_overlay_publish_state",
        "lyrics_overlay_publish_config",
        "quick_launcher_toggle",
        "quick_launcher_hide",
        "open_in_browser",
        "app_settings_apply",
      ]),
    ),
  )
  .expect("failed to run tauri-build");
}
