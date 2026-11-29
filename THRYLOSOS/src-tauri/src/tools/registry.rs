use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;

use super::applications;
use super::filesystem;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PermissionLevel {
    /// Read-only, no side effects. Safe to run without prompting the user.
    Safe,
    /// Has side effects (launches an app, opens Finder) but is reversible/low-risk.
    Elevated,
    /// Destructive or sensitive. Must require explicit user approval. Not used yet.
    Dangerous,
}

/// A single callable capability THRYLOSOS exposes to the intent engine / AI.
pub trait Tool: Send + Sync {
    fn name(&self) -> &'static str;
    fn description(&self) -> &'static str;
    fn permission_level(&self) -> PermissionLevel;
    fn execute(&self, input: Value) -> Result<Value, String>;
}

// ---------- applications.open ----------

struct OpenApplicationTool;

impl Tool for OpenApplicationTool {
    fn name(&self) -> &'static str {
        "applications.open"
    }

    fn description(&self) -> &'static str {
        "Launch an allow-listed macOS application by name."
    }

    fn permission_level(&self) -> PermissionLevel {
        PermissionLevel::Elevated
    }

    fn execute(&self, input: Value) -> Result<Value, String> {
        let application = input
            .get("application")
            .and_then(Value::as_str)
            .ok_or("Missing required field: application")?;

        applications::open_application_inner(application.to_string())
            .map(|_| serde_json::json!({ "success": true }))
    }
}

// ---------- filesystem.list_projects ----------

struct ListProjectsTool;

impl Tool for ListProjectsTool {
    fn name(&self) -> &'static str {
        "filesystem.list_projects"
    }

    fn description(&self) -> &'static str {
        "Scan ~/AI-OS for detectable projects and return structured project data."
    }

    fn permission_level(&self) -> PermissionLevel {
        PermissionLevel::Safe
    }

    fn execute(&self, _input: Value) -> Result<Value, String> {
        let projects = filesystem::list_projects_inner()?;
        serde_json::to_value(projects).map_err(|e| e.to_string())
    }
}

// ---------- filesystem.open_project ----------

struct OpenProjectTool;

impl Tool for OpenProjectTool {
    fn name(&self) -> &'static str {
        "filesystem.open_project"
    }

    fn description(&self) -> &'static str {
        "Reveal a project's folder in Finder given its absolute path."
    }

    fn permission_level(&self) -> PermissionLevel {
        PermissionLevel::Elevated
    }

    fn execute(&self, input: Value) -> Result<Value, String> {
        let path = input
            .get("path")
            .and_then(Value::as_str)
            .ok_or("Missing required field: path")?;

        filesystem::open_project_inner(path.to_string())
            .map(|_| serde_json::json!({ "success": true }))
    }
}

// ---------- Registry ----------

pub struct ToolRegistry {
    tools: HashMap<&'static str, Box<dyn Tool>>,
}

impl ToolRegistry {
    pub fn new() -> Self {
        let mut tools: HashMap<&'static str, Box<dyn Tool>> = HashMap::new();

        let all: Vec<Box<dyn Tool>> = vec![
            Box::new(OpenApplicationTool),
            Box::new(ListProjectsTool),
            Box::new(OpenProjectTool),
        ];

        for tool in all {
            tools.insert(tool.name(), tool);
        }

        Self { tools }
    }

    pub fn execute(&self, tool_name: &str, input: Value) -> Result<Value, String> {
        let tool = self
            .tools
            .get(tool_name)
            .ok_or_else(|| format!("Unknown tool: {tool_name}"))?;

        // Permission gate placeholder — Dangerous tools will require explicit
        // approval once the permission engine exists (section 21). Nothing is
        // Dangerous yet, so this is a no-op today but the enforcement point
        // already exists in the right place.
        match tool.permission_level() {
            PermissionLevel::Dangerous => {
                return Err(format!(
                    "Tool '{tool_name}' requires explicit approval (not yet implemented)"
                ));
            }
            _ => {}
        }

        tool.execute(input)
    }

    pub fn list(&self) -> Vec<(&'static str, &'static str, PermissionLevel)> {
        self.tools
            .values()
            .map(|t| (t.name(), t.description(), t.permission_level()))
            .collect()
    }
}
