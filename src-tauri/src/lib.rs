use std::{fs, io::ErrorKind};
use tauri::Manager;

const STORE_FILE: &str = "tonka_profiles_v1.json";
const MAX_STORE_BYTES: usize = 512 * 1024;

fn store_path(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let directory = app.path().app_data_dir().map_err(|error| format!("Cannot locate app data directory: {error}"))?;
    fs::create_dir_all(&directory).map_err(|error| format!("Cannot create app data directory: {error}"))?;
    Ok(directory.join(STORE_FILE))
}

#[tauri::command]
fn read_profile_store(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = store_path(&app)?;
    match fs::metadata(&path) {
        Ok(metadata) if metadata.len() as usize > MAX_STORE_BYTES => return Err("Profile store exceeds 512 KB".into()),
        Ok(_) => {},
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(format!("Cannot inspect profile store: {error}")),
    }
    fs::read_to_string(path).map(Some).map_err(|error| format!("Cannot read profile store: {error}"))
}

#[tauri::command]
fn write_profile_store(app: tauri::AppHandle, contents: String) -> Result<(), String> {
    if contents.len() > MAX_STORE_BYTES {
        return Err("Profile store payload exceeds 512 KB".into());
    }
    let path = store_path(&app)?;
    let temporary = path.with_extension("json.tmp");
    fs::write(&temporary, contents).map_err(|error| format!("Cannot write profile store: {error}"))?;
    fs::rename(temporary, path).map_err(|error| format!("Cannot commit profile store: {error}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![read_profile_store, write_profile_store])
        .run(tauri::generate_context!())
        .expect("error while running Tonka Construction");
}
