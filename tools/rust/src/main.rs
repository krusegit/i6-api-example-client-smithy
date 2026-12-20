//! `fetch-model` and `generate` for the Rust example (see README.md).

use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};
use std::time::Duration;

use http_body_util::{BodyExt, Empty};
use hyper_util::client::legacy::Client;
use hyper_util::client::legacy::connect::HttpConnector;
use hyper_util::rt::{TokioExecutor, TokioTimer};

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
            std::env::var("I6_PROXY_URL")
                .ok()
                .filter(|url| !url.is_empty()),
        ),
        ["fetch-model", "--proxy", url] => fetch_model(&root, Some(url.to_string())),
        ["generate"] => generate(&root),
        _ => {
            eprintln!(
                "usage: cargo run --manifest-path tools/rust/Cargo.toml -- fetch-model [--proxy URL] | generate"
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

/// Download `<proxy>/smithy.json` over h2c and write it verbatim.
fn fetch_model(root: &Path, proxy: Option<String>) -> Result<(), String> {
    let proxy = proxy.unwrap_or_else(|| "http://127.0.0.1:8080".to_string());
    let url = format!("{}/smithy.json", proxy.trim_end_matches('/'));
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| e.to_string())?;
    let body = runtime.block_on(async {
        let client: Client<HttpConnector, Empty<hyper::body::Bytes>> =
            Client::builder(TokioExecutor::new())
                .http2_only(true)
                .timer(TokioTimer::new())
                .build(HttpConnector::new());
        let uri = url.parse().map_err(|e| format!("invalid URL {url}: {e}"))?;
        let fetch = async {
            let response = client.get(uri).await.map_err(|e| format!("{e:?}"))?;
            let status = response.status();
            let body = response
                .into_body()
                .collect()
                .await
                .map_err(|e| e.to_string())?
                .to_bytes();
            if status != 200 {
                return Err(format!(
                    "expected HTTP 200, got {status}: {}",
                    String::from_utf8_lossy(&body)
                ));
            }
            Ok(body)
        };
        tokio::time::timeout(Duration::from_secs(10), fetch)
            .await
            .map_err(|_| "timed out after 10 s".to_string())?
    });
    let body = body.map_err(|e| {
        format!("GET {url}: {e}\nIs the platform running? Pass --proxy URL or set I6_PROXY_URL.")
    })?;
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
