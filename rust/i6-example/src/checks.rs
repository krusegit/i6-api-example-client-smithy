//! What the echo APIs are expected to return, kept out of `main.rs` so the
//! example reads as plain client usage. Each check returns the problems it
//! found (empty means pass); [`Checks`] prints one PASS/FAIL line per check.

use std::fmt::Debug;
use std::process::ExitCode;

use i6_echo_alpha::operation::echo::EchoOutput;
use i6_echo_beta::operation::reverse::ReverseOutput;

/// Tally of checks, printed as they happen.
#[derive(Debug, Default)]
pub struct Checks {
    passed: usize,
    failed: usize,
}

impl Checks {
    /// Record one check: `PASS name`, or `FAIL name` plus its problems.
    pub fn check(&mut self, name: &str, problems: &[String]) {
        if problems.is_empty() {
            self.passed += 1;
            println!("PASS {name}");
        } else {
            self.failed += 1;
            println!("FAIL {name}");
            for problem in problems {
                println!("       - {problem}");
            }
        }
    }

    /// `All N checks passed.` or `K of N checks FAILED`.
    #[must_use]
    pub fn summary(&self) -> String {
        let total = self.passed + self.failed;
        if self.failed == 0 {
            format!("All {total} checks passed.")
        } else {
            format!("{} of {total} checks FAILED", self.failed)
        }
    }

    /// 0 when every check passed, 1 otherwise.
    pub fn exit_code(&self) -> ExitCode {
        if self.failed == 0 { ExitCode::SUCCESS } else { ExitCode::FAILURE }
    }
}

fn expect<T: PartialEq + Debug + ?Sized>(field: &str, expected: &T, actual: &T) -> Vec<String> {
    if expected == actual { Vec::new() } else { vec![format!("{field}: expected {expected:?}, got {actual:?}")] }
}

/// An `info` response names the API it was sent to.
#[must_use]
pub fn info(api: &str, name: &str) -> Vec<String> {
    expect("name", api, name)
}

/// `message` comes back concatenated `repeat` times (no separator).
#[must_use]
pub fn echo(message: &str, repeat: i32, reply: &EchoOutput) -> Vec<String> {
    let expected = message.repeat(usize::try_from(repeat).unwrap_or(0));
    let mut problems = expect("message", expected.as_str(), reply.message());
    problems.extend(expect("repeated", &i64::from(repeat), &reply.repeated()));
    problems.extend(expect("served_by", "echo-alpha", reply.served_by()));
    problems
}

/// `text` reversed by Unicode scalar values, then uppercased if asked, with
/// Rust's full Unicode mapping (`ß` becomes `SS`, so the result can be longer
/// than the input); tags unchanged; `char_count` counts the input's scalar
/// values.
#[must_use]
pub fn reverse(text: &str, tags: &[&str], uppercase: bool, reply: &ReverseOutput) -> Vec<String> {
    let reversed: String = text.chars().rev().collect();
    let expected = if uppercase { reversed.to_uppercase() } else { reversed };
    let mut problems = expect("reversed", expected.as_str(), reply.reversed());
    let got_tags: Vec<&str> = reply.tags().iter().map(String::as_str).collect();
    problems.extend(expect("tags", tags, got_tags.as_slice()));
    let count = i64::try_from(text.chars().count()).unwrap_or(i64::MAX);
    problems.extend(expect("char_count", &count, &reply.char_count()));
    problems.extend(expect("served_by", "echo-beta", reply.served_by()));
    problems
}

/// The rejected call carried the expected HTTP status.
#[must_use]
pub fn status(expected: u16, actual: Option<u16>) -> Vec<String> {
    expect("HTTP status", &Some(expected), &actual)
}

#[cfg(test)]
#[path = "checks_tests.rs"]
mod tests;
