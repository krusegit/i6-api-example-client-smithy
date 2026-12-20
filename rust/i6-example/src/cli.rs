//! Command-line options and proxy URL resolution.

use std::process::ExitCode;

/// Environment variable that overrides the default proxy URL.
pub const PROXY_ENV_VAR: &str = "I6_PROXY_URL";
/// Proxy URL used when neither `--proxy` nor `I6_PROXY_URL` is set.
pub const DEFAULT_PROXY_URL: &str = "http://127.0.0.1:8080";

/// Usage text for `--help` and usage errors.
pub const USAGE: &str = "\
usage: i6-example [-h] [--proxy URL]

Call echo-alpha and echo-beta through the i6 proxy and verify the results.

options:
  -h, --help   show this help message and exit
  --proxy URL  i6 proxy base URL (default: $I6_PROXY_URL or http://127.0.0.1:8080)";

/// The proxy URL to use, or the exit code when the program should stop here
/// (after `--help`, or a usage error, which is printed).
///
/// # Errors
///
/// Returns exit code 0 after `--help` and 2 after a usage error.
pub fn proxy_from_args() -> Result<String, ExitCode> {
    let cli = match parse_args(std::env::args().skip(1)) {
        Ok(Command::Run(proxy)) => proxy,
        Ok(Command::Help) => {
            println!("{USAGE}");
            return Err(ExitCode::SUCCESS);
        }
        Err(message) => {
            eprintln!("{USAGE}\n\ni6-example: error: {message}");
            return Err(ExitCode::from(2));
        }
    };
    resolve_proxy_url(cli, std::env::var(PROXY_ENV_VAR).ok()).map_err(|message| {
        eprintln!("i6-example: error: {message}");
        ExitCode::from(2)
    })
}

/// What the command line asks for.
#[derive(Debug, PartialEq, Eq)]
pub enum Command {
    /// Run the checks, with the `--proxy` value if one was given.
    Run(Option<String>),
    /// Print the usage text.
    Help,
}

/// Parse the command line (without the program name).
///
/// # Errors
///
/// Returns a message for unknown arguments or a `--proxy` without a value.
pub fn parse_args<I>(args: I) -> Result<Command, String>
where
    I: IntoIterator<Item = String>,
{
    let mut proxy = None;
    let mut args = args.into_iter();
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "-h" | "--help" => return Ok(Command::Help),
            "--proxy" => {
                let value = args.next().ok_or("argument --proxy: expected a URL")?;
                proxy = Some(value);
            }
            other => match other.strip_prefix("--proxy=") {
                Some(value) => proxy = Some(value.to_owned()),
                None => return Err(format!("unrecognized argument: {other}")),
            },
        }
    }
    Ok(Command::Run(proxy))
}

/// Pick the proxy URL (`--proxy`, then a non-empty `I6_PROXY_URL`, then the
/// default) and check that it is something the h2c transport can use.
///
/// The result has no trailing slash, so it can be used as the generated
/// clients' `endpoint_url` and joined with `/smithy.json`.
///
/// # Errors
///
/// Returns a message when the URL is not an `http://host[:port]` base URL.
pub fn resolve_proxy_url(cli: Option<String>, env: Option<String>) -> Result<String, String> {
    let url = cli.or(env.filter(|value| !value.is_empty())).unwrap_or_else(|| DEFAULT_PROXY_URL.to_owned());
    let trimmed = url.trim_end_matches('/');
    let uri: http::Uri = trimmed.parse().map_err(|error| format!("invalid proxy URL {url:?}: {error}"))?;
    if uri.scheme_str() != Some("http") {
        return Err(format!("invalid proxy URL {url:?}: the i6 proxy speaks HTTP/2 over cleartext, use http://"));
    }
    if uri.host().is_none_or(str::is_empty) || !matches!(uri.path(), "" | "/") || uri.query().is_some() {
        return Err(format!("invalid proxy URL {url:?}: expected http://host[:port]"));
    }
    Ok(trimmed.to_owned())
}

#[cfg(test)]
mod tests {
    use super::{Command, DEFAULT_PROXY_URL, parse_args, resolve_proxy_url};

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|&arg| arg.to_owned()).collect()
    }

    fn url(value: &str) -> String {
        value.to_owned()
    }

    #[test]
    fn parses_proxy_forms_and_help() {
        assert_eq!(parse_args(args(&[])), Ok(Command::Run(None)));
        let expected = Ok(Command::Run(Some(url("http://h:1"))));
        assert_eq!(parse_args(args(&["--proxy", "http://h:1"])), expected);
        assert_eq!(parse_args(args(&["--proxy=http://h:1"])), expected);
        // The last --proxy wins, like most CLIs.
        let both = args(&["--proxy", "http://a:1", "--proxy=http://h:1"]);
        assert_eq!(parse_args(both), expected);
        assert_eq!(parse_args(args(&["-h"])), Ok(Command::Help));
        assert_eq!(parse_args(args(&["--proxy=x", "--help"])), Ok(Command::Help));
    }

    #[test]
    fn rejects_bad_arguments() {
        assert_eq!(parse_args(args(&["--proxy"])), Err("argument --proxy: expected a URL".to_owned()));
        assert_eq!(parse_args(args(&["--bogus"])), Err("unrecognized argument: --bogus".to_owned()));
        assert!(parse_args(args(&["http://h:1"])).is_err());
    }

    #[test]
    fn cli_wins_then_env_then_default() -> Result<(), String> {
        let env = Some(url("http://env:2"));
        assert_eq!(resolve_proxy_url(Some(url("http://cli:1")), env.clone())?, "http://cli:1");
        assert_eq!(resolve_proxy_url(None, env)?, "http://env:2");
        assert_eq!(resolve_proxy_url(None, Some(url("")))?, DEFAULT_PROXY_URL);
        assert_eq!(resolve_proxy_url(None, None)?, DEFAULT_PROXY_URL);
        Ok(())
    }

    #[test]
    fn trailing_slashes_are_trimmed() -> Result<(), String> {
        assert_eq!(resolve_proxy_url(Some(url("http://h:1/")), None)?, "http://h:1");
        assert_eq!(resolve_proxy_url(Some(url("http://[::1]:8080//")), None)?, "http://[::1]:8080");
        Ok(())
    }

    #[test]
    fn rejects_urls_the_h2c_transport_cannot_use() {
        for bad in ["https://h:1", "h:1", "http://", "http://h:1/api", "http://h:1?x=1", "not a url"] {
            assert!(resolve_proxy_url(Some(url(bad)), None).is_err(), "{bad} was accepted");
        }
    }
}
