//! Developer tasks for the Rust example, run as `cargo xtask <task>`.
//!
//! - `fetch-model [--proxy URL]`: download `GET <proxy>/smithy.json` over h2c
//!   and write it verbatim to `model/i6-api.smithy.json`.
//! - `generate`: run smithy-rs through the model's Gradle build and copy its
//!   output to `rust/generated/`.
//!
//! Plain Rust with no shell scripts, so both tasks work on every OS.

#![forbid(unsafe_code)]

mod fetch_model;
mod generate;

use std::path::{Path, PathBuf};
use std::process::ExitCode;

const USAGE: &str = "\
usage: cargo xtask <task>

tasks:
  fetch-model [--proxy URL]  snapshot GET <proxy>/smithy.json to model/i6-api.smithy.json
                             (default proxy: $I6_PROXY_URL or http://127.0.0.1:8080)
  generate                   run smithy-rs (model/codegen/rust) and refresh rust/generated/";

/// Environment variable that overrides the default proxy URL.
const PROXY_ENV_VAR: &str = "I6_PROXY_URL";
/// Proxy URL used when neither `--proxy` nor `I6_PROXY_URL` is set.
const DEFAULT_PROXY_URL: &str = "http://127.0.0.1:8080";

/// What the command line asks for.
#[derive(Debug, PartialEq, Eq)]
enum Task {
    FetchModel(Option<String>),
    Generate,
    Help,
}

fn parse_args<I: IntoIterator<Item = String>>(args: I) -> Result<Task, String> {
    let mut args = args.into_iter();
    let task = match args.next().as_deref() {
        Some("fetch-model") => {
            let mut proxy = None;
            while let Some(arg) = args.next() {
                match arg.as_str() {
                    "--proxy" => proxy = Some(args.next().ok_or("--proxy expects a URL")?),
                    other => match other.strip_prefix("--proxy=") {
                        Some(value) => proxy = Some(value.to_owned()),
                        None => return Err(format!("unrecognized argument: {other}")),
                    },
                }
            }
            return Ok(Task::FetchModel(proxy));
        }
        Some("generate") => Task::Generate,
        Some("-h" | "--help") => Task::Help,
        Some(other) => return Err(format!("unknown task: {other}")),
        None => return Err("missing task".to_owned()),
    };
    match args.next() {
        Some(extra) => Err(format!("unrecognized argument: {extra}")),
        None => Ok(task),
    }
}

/// The proxy URL the same way the CLI picks it: `--proxy`, then a non-empty
/// `I6_PROXY_URL`, then the default; trailing slashes removed.
fn resolve_proxy_url(cli: Option<String>, env: Option<String>) -> String {
    let url = cli.or(env.filter(|value| !value.is_empty())).unwrap_or_else(|| DEFAULT_PROXY_URL.to_owned());
    url.trim_end_matches('/').to_owned()
}

/// The repository root (the parent of `rust/`).
fn repo_root() -> PathBuf {
    let xtask_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
    xtask_dir.ancestors().nth(2).unwrap_or(xtask_dir).to_path_buf()
}

fn main() -> ExitCode {
    let task = match parse_args(std::env::args().skip(1)) {
        Ok(Task::Help) => {
            println!("{USAGE}");
            return ExitCode::SUCCESS;
        }
        Ok(task) => task,
        Err(message) => {
            eprintln!("{USAGE}\n\nxtask: error: {message}");
            return ExitCode::from(2);
        }
    };
    let root = repo_root();
    let result = match task {
        Task::FetchModel(proxy) => {
            let proxy = resolve_proxy_url(proxy, std::env::var(PROXY_ENV_VAR).ok());
            fetch_model::run(&root, &proxy)
        }
        Task::Generate => generate::run(&root),
        Task::Help => Ok(()),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("xtask: error: {message}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{DEFAULT_PROXY_URL, Task, parse_args, repo_root, resolve_proxy_url};

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|&arg| arg.to_owned()).collect()
    }

    #[test]
    fn parses_tasks() {
        assert_eq!(parse_args(args(&["generate"])), Ok(Task::Generate));
        assert_eq!(parse_args(args(&["fetch-model"])), Ok(Task::FetchModel(None)));
        let expected = Ok(Task::FetchModel(Some("http://h:1".to_owned())));
        assert_eq!(parse_args(args(&["fetch-model", "--proxy", "http://h:1"])), expected);
        assert_eq!(parse_args(args(&["fetch-model", "--proxy=http://h:1"])), expected);
        assert_eq!(parse_args(args(&["--help"])), Ok(Task::Help));
        for bad in [&[][..], &["nope"], &["generate", "x"], &["fetch-model", "--proxy"]] {
            assert!(parse_args(args(bad)).is_err(), "{bad:?} was accepted");
        }
    }

    #[test]
    fn proxy_resolution_matches_the_cli() {
        let env = Some("http://env:2/".to_owned());
        assert_eq!(resolve_proxy_url(Some("http://cli:1".to_owned()), env.clone()), "http://cli:1");
        assert_eq!(resolve_proxy_url(None, env), "http://env:2");
        assert_eq!(resolve_proxy_url(None, Some(String::new())), DEFAULT_PROXY_URL);
    }

    #[test]
    fn repo_root_holds_the_model() {
        assert!(repo_root().join("model").join("i6-api.smithy.json").is_file());
    }
}
