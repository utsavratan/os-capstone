use std::process::Command;

pub fn open_application_inner(application: String) -> Result<(), String> {
    let allowed_apps = ["Visual Studio Code", "Terminal", "Safari"];

    if !allowed_apps.contains(&application.as_str()) {
        return Err(format!("Application '{}' is not allowed yet.", application));
    }

    Command::new("open")
        .args(["-a", &application])
        .spawn()
        .map_err(|error| format!("Failed to open {}: {}", application, error))?;

    Ok(())
}

#[tauri::command]
pub fn open_application(application: String) -> Result<String, String> {
    open_application_inner(application.clone())?;
    Ok(format!("{} opened successfully.", application))
}
