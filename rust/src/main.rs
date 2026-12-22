//! Calls the echo-alpha and echo-beta APIs of the i6 platform.

use i6_echo_alpha::operation::echo::EchoError;
use i6_echo_alpha::types::EchoStyle;
use i6_echo_beta::types::{Case, CaseStyle, Replace, ReverseStruct, TransformUnion, Truncate};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let base_url = std::env::var("I6_BASE_URL").unwrap_or("https://localhost:8443".into());
    let config = i6_echo_alpha::Config::builder().endpoint_url(&base_url);
    let alpha = i6_echo_alpha::Client::from_conf(config.build());
    let config = i6_echo_beta::Config::builder().endpoint_url(&base_url);
    let beta = i6_echo_beta::Client::from_conf(config.build());

    // Repeat a message three times.
    let reply = alpha.echo().message("hello ").repeat(3).send().await?;
    println!("{}", reply.message());

    // Shout it.
    let request = alpha.echo().message("hello i6").style(EchoStyle::Shout);
    let reply = request.send().await?;
    println!("{}", reply.message());

    // Run a text through a list of steps, applied in order.
    let replace = Replace::builder().from("platform").to("i6 world").build()?;
    let case = Case::builder().style(CaseStyle::Upper).build()?;
    let reverse = ReverseStruct::builder().build();
    let truncate = Truncate::builder().max_chars(5).build()?;
    let reply = beta
        .transform()
        .text("hello platform")
        .steps(TransformUnion::Replace(replace))
        .steps(TransformUnion::Case(case))
        .steps(TransformUnion::Reverse(reverse))
        .steps(TransformUnion::Truncate(truncate))
        .send()
        .await?;
    println!("{}", reply.result());

    // Every operation has its own typed errors.
    match alpha.echo().message("top secret plans").send().await {
        Ok(reply) => println!("{}", reply.message()),
        Err(err) => match err.into_service_error() {
            EchoError::ForbiddenWord(e) => println!("{:?} is not allowed", e.word()),
            EchoError::ValidationError(e) => println!("{}: {}", e.field(), e.reason()),
            other => return Err(other.into()),
        },
    }

    Ok(())
}
