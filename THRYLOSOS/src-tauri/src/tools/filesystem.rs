use std::fs;
use std::path::PathBuf;
use std::process::Command;

pub fn list_projects_inner() -> Result<Vec<String>, String> {
    let home = dirs::home_dir().ok_or_else(|| "Could not find the home directory.".to_string())?;

    let projects_dir: PathBuf = home.join("AI-OS");

    if !projects_dir.exists() {
        return Err(format!(
            "Projects directory does not exist: {}",
            projects_dir.display()
        ));
    }

    let entries = fs::read_dir(&projects_dir)
        .map_err(|error| format!("Could not read projects directory: {}", error))?;

    let mut projects = Vec::new();

    for entry in entries {
        let entry = entry.map_err(|error| error.to_string())?;

        let path = entry.path();

        if !path.is_dir() {
            continue;
        }

        let Some(name) = path.file_name() else {
            continue;
        };

        let name = name.to_string_lossy().to_string();

        // Ignore hidden/system folders.
        if name.starts_with('.') {
            continue;
        }

        // Ignore dependency folders.
        if name == "node_modules" || name == "target" || name == "dist" || name == "build" {
            continue;
        }

        projects.push(name);
    }

    projects.sort();

    Ok(projects)
}

#[tauri::command]
pub fn list_projects() -> Result<Vec<String>, String> {
    list_projects_inner()
}

pub fn open_project_inner(path: String) -> Result<(), String> {
    let path = PathBuf::from(path);

    if !path.is_absolute() {
        return Err("Project path must be absolute.".to_string());
    }

    if !path.exists() {
        return Err(format!("Project path does not exist: {}", path.display()));
    }

    Command::new("open")
        .args(["-R", path.to_string_lossy().as_ref()])
        .spawn()
        .map_err(|error| format!("Failed to open project in Finder: {}", error))?;

    Ok(())
}

#[tauri::command]
pub fn open_project(path: String) -> Result<String, String> {
    open_project_inner(path.clone())?;
    Ok(format!("Opened {} in Finder.", path))
}
