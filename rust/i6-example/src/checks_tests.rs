use std::error::Error;

use i6_echo_alpha::operation::echo::EchoOutput;
use i6_echo_beta::operation::reverse::ReverseOutput;

use super::{Checks, echo, info, reverse, status};

/// The text `main.rs` sends to `reverse`.
const GREETING: &str = "Grüße, i6 ✓";
const TAGS: [&str; 2] = ["demo", "ünïcode"];
const NONE: [String; 0] = [];

fn echo_reply(message: &str, repeated: i64, served_by: &str) -> Result<EchoOutput, Box<dyn Error>> {
    let reply =
        EchoOutput::builder().message(message).repeated(repeated).served_by(served_by).instance("i-1").build()?;
    Ok(reply)
}

fn reverse_reply(reversed: &str, tags: &[&str], char_count: i64) -> Result<ReverseOutput, Box<dyn Error>> {
    let reply = ReverseOutput::builder()
        .reversed(reversed)
        .set_tags(Some(tags.iter().map(|&tag| tag.to_owned()).collect()))
        .char_count(char_count)
        .served_by("echo-beta")
        .instance("i-2")
        .build()?;
    Ok(reply)
}

#[test]
fn info_compares_the_name() {
    assert_eq!(info("echo-alpha", "echo-alpha"), NONE);
    assert_eq!(info("echo-alpha", "echo-beta"), [r#"name: expected "echo-alpha", got "echo-beta""#]);
}

#[test]
fn echo_is_concatenated_without_separator() -> Result<(), Box<dyn Error>> {
    assert_eq!(echo("hi ✓", 3, &echo_reply("hi ✓hi ✓hi ✓", 3, "echo-alpha")?), NONE);
    let problems = echo("hi", 3, &echo_reply("hi hi hi", 1, "echo-beta")?);
    assert_eq!(
        problems,
        [
            r#"message: expected "hihihi", got "hi hi hi""#,
            "repeated: expected 3, got 1",
            r#"served_by: expected "echo-alpha", got "echo-beta""#,
        ]
    );
    Ok(())
}

#[test]
fn reverse_is_by_scalar_value_then_uppercase() -> Result<(), Box<dyn Error>> {
    // 11 scalar values (15 bytes); ß uppercases to SS.
    assert_eq!(reverse(GREETING, &TAGS, true, &reverse_reply("✓ 6I ,ESSÜRG", &TAGS, 11)?), NONE);
    assert_eq!(reverse(GREETING, &TAGS, false, &reverse_reply("✓ 6i ,eßürG", &TAGS, 11)?), NONE);
    // A combining accent is its own scalar value and moves in front.
    assert_eq!(reverse("e\u{301}a", &[], false, &reverse_reply("a\u{301}e", &[], 3)?), NONE);
    // ﬁ uppercases to two letters: reverse first, then uppercase.
    assert_eq!(reverse("ﬁx", &[], true, &reverse_reply("XFI", &[], 2)?), NONE);
    Ok(())
}

#[test]
fn reverse_catches_case_mapping_counts_and_tags() -> Result<(), Box<dyn Error>> {
    // ß mapped to the capital sharp s, a byte count, and a dropped tag.
    let reply = reverse_reply("✓ 6I ,EẞÜRG", &TAGS[..1], 15)?;
    let problems = reverse(GREETING, &TAGS, true, &reply);
    assert_eq!(problems.len(), 3, "{problems:?}");
    assert!(problems[0].starts_with("reversed: expected"), "{problems:?}");
    assert_eq!(problems[1], r#"tags: expected ["demo", "ünïcode"], got ["demo"]"#);
    assert_eq!(problems[2], "char_count: expected 11, got 15");
    Ok(())
}

#[test]
fn status_and_summary() {
    assert_eq!(status(400, Some(400)), NONE);
    assert_eq!(status(400, None), ["HTTP status: expected Some(400), got None"]);
    let mut checks = Checks::default();
    checks.check("a", &[]);
    assert_eq!(checks.summary(), "All 1 checks passed.");
    checks.check("b", &["x".to_owned()]);
    assert_eq!(checks.summary(), "1 of 2 checks FAILED");
}
