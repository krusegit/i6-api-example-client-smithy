//! `cargo xtask generate`: run smithy-rs and refresh `rust/generated/`.
//!
//! The generator runs inside the shared Gradle build in `model/` (subproject
//! `:rust`, configured by `model/codegen/rust/smithy-build.json`). Its output
//! for each projection is copied verbatim; nothing is post-processed.

use std::fs;
use std::path::Path;
use std::process::Command;

/// (Smithy projection, crate directory under `rust/generated/`).
const CRATES: [(&str, &str); 2] = [("echo-alpha", "i6-echo-alpha"), ("echo-beta", "i6-echo-beta")];

/// Name of the smithy-rs client plugin, which is also its output directory.
const PLUGIN: &str = "rust-client-codegen";

/// Run the generator and replace each generated crate with its fresh output.
///
/// # Errors
///
/// Returns a message when Gradle fails, an expected output is missing, or a
/// file operation fails.
pub fn run(root: &Path) -> Result<(), String> {
    let model = root.join("model");
    let wrapper = model.join(if cfg!(windows) { "gradlew.bat" } else { "gradlew" });
    // `clean` first so files for removed shapes cannot linger in the output.
    let status = Command::new(&wrapper)
        .args(["--quiet", ":rust:clean", ":rust:smithyBuild"])
        .current_dir(&model)
        .status()
        .map_err(|error| format!("cannot run {}: {error}", wrapper.display()))?;
    if !status.success() {
        return Err(format!("{} :rust:smithyBuild failed ({status})", wrapper.display()));
    }
    let projections = model.join("codegen/rust/build/smithyprojections/rust");
    let generated = root.join("rust").join("generated");
    // Check every output before deleting anything: if `generated/` were left
    // half-empty, Cargo could no longer load the workspace to rerun this task.
    let mut outputs = Vec::new();
    for (projection, krate) in CRATES {
        let source = projections.join(projection).join(PLUGIN);
        if !source.join("Cargo.toml").is_file() {
            return Err(format!("smithy-rs produced no crate in {}", source.display()));
        }
        outputs.push((source, generated.join(krate)));
    }
    for (source, target) in outputs {
        if target.exists() {
            fs::remove_dir_all(&target).map_err(|error| format!("cannot remove {}: {error}", target.display()))?;
        }
        let files = copy_tree(&source, &target)?;
        println!("{}: {files} files", target.display());
    }
    Ok(())
}

/// Copy a directory tree; returns the number of files copied.
fn copy_tree(source: &Path, target: &Path) -> Result<usize, String> {
    fs::create_dir_all(target).map_err(|error| format!("cannot create {}: {error}", target.display()))?;
    let entries = fs::read_dir(source).map_err(|error| format!("cannot read {}: {error}", source.display()))?;
    let mut files = 0;
    for entry in entries {
        let entry = entry.map_err(|error| format!("cannot read {}: {error}", source.display()))?;
        let from = entry.path();
        let to = target.join(entry.file_name());
        let kind = entry.file_type().map_err(|error| format!("cannot stat {}: {error}", from.display()))?;
        if kind.is_dir() {
            files += copy_tree(&from, &to)?;
        } else {
            fs::copy(&from, &to)
                .map_err(|error| format!("cannot copy {} to {}: {error}", from.display(), to.display()))?;
            files += 1;
        }
    }
    Ok(files)
}
