//! `fetch-model` and `generate` for the Rust example (see README.md).

use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};
use std::time::Duration;

/// (Smithy projection, crate directory under `rust/clients/`).
const CRATES: [(&str, &str); 2] = [
    ("echo-alpha", "i6-echo-alpha"),
    ("echo-beta", "i6-echo-beta"),
];

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let result = match args
        .iter()
        .map(String::as_str)
        .collect::<Vec<_>>()
        .as_slice()
    {
        ["fetch-model"] => fetch_model(
            &root,
            std::env::var("I6_BASE_URL")
                .ok()
                .filter(|url| !url.is_empty()),
        ),
        ["fetch-model", url] => fetch_model(&root, Some(url.to_string())),
        ["generate"] => generate(&root),
        _ => {
            eprintln!(
                "usage: cargo run --manifest-path tools/rust/Cargo.toml -- fetch-model [BASE_URL] | generate"
            );
            return ExitCode::from(2);
        }
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("error: {message}");
            ExitCode::FAILURE
        }
    }
}

/// Download `<base>/smithy.json` and write it verbatim.
fn fetch_model(root: &Path, base: Option<String>) -> Result<(), String> {
    let base = base.unwrap_or_else(|| "https://localhost:8443".to_string());
    let url = format!("{}/smithy.json", base.trim_end_matches('/'));
    let hint = "Is the platform running? Pass BASE_URL or set I6_BASE_URL; trust a private CA with SSL_CERT_FILE.";
    let fetch = || -> Result<Vec<u8>, reqwest::Error> {
        let client = reqwest::blocking::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()?;
        let response = client.get(&url).send()?.error_for_status()?;
        Ok(response.bytes()?.to_vec())
    };
    let body = fetch().map_err(|e| format!("GET {url}: {}\n{hint}", chain(&e)))?;
    let document: serde_json::Value =
        serde_json::from_slice(&body).map_err(|e| format!("{url}: not JSON: {e}"))?;
    if !document
        .as_object()
        .is_some_and(|object| object.contains_key("smithy"))
    {
        return Err(format!(
            "{url}: not a Smithy JSON AST (no top-level \"smithy\" key)"
        ));
    }
    let target = root.join("model/i6-api.smithy.json");
    std::fs::write(&target, &body)
        .map_err(|e| format!("cannot write {}: {e}", target.display()))?;
    println!(
        "wrote model/i6-api.smithy.json ({} bytes) from {url}",
        body.len()
    );
    Ok(())
}

/// The error and its causes on one line ("error sending request: ...: Connection refused").
fn chain(error: &dyn std::error::Error) -> String {
    let causes = std::iter::successors(Some(error), |&e| e.source()).map(|e| e.to_string());
    causes.collect::<Vec<_>>().join(": ")
}

/// Run smithy-rs via the model's Gradle build and copy its output to `rust/clients/`.
fn generate(root: &Path) -> Result<(), String> {
    let model = root.join("model");
    let gradlew = model.join(if cfg!(windows) {
        "gradlew.bat"
    } else {
        "gradlew"
    });
    // `clean` first so files of removed shapes cannot linger in the output.
    let status = Command::new(&gradlew)
        .args(["--quiet", ":rust:clean", ":rust:smithyBuild"])
        .current_dir(&model)
        .status()
        .map_err(|e| format!("cannot run {}: {e}", gradlew.display()))?;
    if !status.success() {
        return Err(format!("gradlew :rust:smithyBuild failed ({status})"));
    }
    // Check every output first: Cargo cannot load the rust/ workspace while a client crate is missing.
    let outputs: Vec<(PathBuf, PathBuf)> = CRATES
        .iter()
        .map(|(projection, name)| {
            let source = model
                .join("codegen/rust/build/smithyprojections/rust")
                .join(projection)
                .join("rust-client-codegen");
            (source, root.join("rust/clients").join(name))
        })
        .collect();
    if let Some((source, _)) = outputs
        .iter()
        .find(|(source, _)| !source.join("Cargo.toml").is_file())
    {
        return Err(format!(
            "smithy-rs produced no crate in {}",
            source.display()
        ));
    }
    for (source, target) in outputs {
        if target.exists() {
            std::fs::remove_dir_all(&target)
                .map_err(|e| format!("cannot remove {}: {e}", target.display()))?;
        }
        copy_tree(&source, &target)
            .map_err(|e| format!("cannot copy to {}: {e}", target.display()))?;
        println!(
            "refreshed {}",
            target.strip_prefix(root).unwrap_or(&target).display()
        );
    }
    Ok(())
}

fn copy_tree(source: &Path, target: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(target)?;
    for entry in std::fs::read_dir(source)? {
        let entry = entry?;
        if entry.file_type()?.is_dir() {
            copy_tree(&entry.path(), &target.join(entry.file_name()))?;
        } else {
            std::fs::copy(entry.path(), target.join(entry.file_name()))?;
        }
    }
    Ok(())
}
