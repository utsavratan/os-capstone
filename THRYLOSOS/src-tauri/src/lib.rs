mod tools;

use tools::registry::ToolRegistry;

#[tauri::command]
fn execute_tool(
    registry: tauri::State<ToolRegistry>,
    tool_name: String,
    input: serde_json::Value,
) -> Result<serde_json::Value, String> {
    registry.execute(&tool_name, input)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ToolRegistry::new())
        .invoke_handler(tauri::generate_handler![
            tools::applications::open_application,
            tools::filesystem::list_projects,
            tools::filesystem::open_project,
            execute_tool
        ])
        .run(tauri::generate_context!())
        .expect("error while running THRYLOSOS");
}
