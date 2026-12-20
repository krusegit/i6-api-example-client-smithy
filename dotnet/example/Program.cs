using Microsoft.Kiota.Abstractions;
using Microsoft.Kiota.Abstractions.Authentication;
using Microsoft.Kiota.Abstractions.Serialization;
using Microsoft.Kiota.Bundle;
using Microsoft.Kiota.Http.HttpClientLibrary.Middleware.Options;
using I6Example.EchoAlpha;
using I6Example.EchoBeta;
using Alpha = I6Example.EchoAlpha.Models;
using Beta = I6Example.EchoBeta.Models;

// Usage: dotnet run -- [BASE_URL]   (default: $I6_BASE_URL, else https://localhost:8443)
// A private CA is trusted through the standard SSL_CERT_FILE variable (.NET on Linux reads it).
var baseUrl = args is [var arg, ..] ? arg
    : Environment.GetEnvironmentVariable("I6_BASE_URL") is { Length: > 0 } env ? env
    : "https://localhost:8443";

// Kiota's default HttpClient and middleware (retry, redirect, ...): HTTP/2 via ALPN on https://.
using var adapter = new DefaultRequestAdapter(new AnonymousAuthenticationProvider()) { BaseUrl = baseUrl.TrimEnd('/') };
var alpha = new EchoAlphaClient(adapter).EchoAlpha;
var beta = new EchoBetaClient(adapter).EchoBeta;

var failed = 0;
void Check(string what, bool ok, string detail)
{
    Console.WriteLine($"{(ok ? "ok  " : "FAIL")} {what}: {detail}");
    failed += ok ? 0 : 1;
}

try
{
    await Echo();
    await Transform();
    await Errors();
}
catch (HttpRequestException e)
{
    // Connection refused, DNS, TLS (untrusted CA: set SSL_CERT_FILE), ...
    var cause = e.InnerException is { } inner && !e.Message.Contains(inner.Message) ? $" ({inner.Message})" : "";
    Console.Error.WriteLine($"cannot reach the i6 platform at {baseUrl}: {e.Message}{cause}");
    return 1;
}
catch (AggregateException e) when (e.InnerException is ApiException last)
{
    // Kiota's RetryHandler gave up on a 429/503/504 (see the quota example below).
    Console.Error.WriteLine($"{baseUrl} kept answering HTTP {last.ResponseStatusCode}: {e.Message.Split(" (")[0]}");
    return 1;
}
catch (ApiException e)
{
    Console.Error.WriteLine($"unexpected HTTP {e.ResponseStatusCode} ({e.GetType().Name}, x-amzn-errortype {ErrorType(e)}) from {baseUrl}");
    return 1;
}

Console.WriteLine(failed == 0 ? "All checks passed." : $"{failed} check(s) FAILED.");
return failed == 0 ? 0 : 1;

// 1. echo: defaults, then the EchoStyle enum.
async Task Echo()
{
    // The generated constructor fills in the model's default repeat = 1, so it is sent. The
    // default style "plain" is not filled in, so style is omitted and the server applies it.
    var plain = new Alpha.EchoRequestContent { Message = "hello i6" };
    Console.WriteLine($"     sending {await KiotaJsonSerializer.SerializeAsStringAsync(plain)}");
    var reply = await alpha.Echo.PostAsync(plain);
    Check("echo (defaults)", reply is { Message: "hello i6", Repeated: 1, Style: Alpha.EchoStyle.Plain, ServedBy: "echo-alpha" },
        $"\"{reply?.Message}\" repeated {reply?.Repeated}, style {reply?.Style}, served by {reply?.ServedBy} ({reply?.Instance})");

    reply = await alpha.Echo.PostAsync(new() { Message = "hello i6 ", Repeat = 2, Style = Alpha.EchoStyle.Shout });
    Check("echo (shout, repeat 2)", reply is { Message: "HELLO I6 HELLO I6 ", Repeated: 2, Style: Alpha.EchoStyle.Shout },
        $"\"{reply?.Message}\" repeated {reply?.Repeated}, style {reply?.Style}");
}

// 2. transform: one step of each union variant.
async Task Transform()
{
    // smithy-openapi's "unionStrategy": "structure" turns the TransformUnion union into a class
    // with one nullable property per variant: set exactly one of them.
    var reply = await beta.Transform.PostAsync(new()
    {
        Text = "Hello, i6 world",
        Steps =
        [
            new() { Reverse = new() },
            new() { Case = new() { Style = Beta.CaseStyle.Upper } },
            new() { Replace = new() { From = "O", To = "0" } },
            new() { Truncate = new() { MaxChars = 8 } },
        ],
    });
    Check("transform", reply is { Result: "DLR0W 6I", ServedBy: "echo-beta" }, $"\"{reply?.Result}\", served by {reply?.ServedBy}");

    string[] expected = ["dlrow 6i ,olleH", "DLROW 6I ,OLLEH", "DLR0W 6I ,0LLEH", "DLR0W 6I"];
    var applied = reply?.Applied ?? [];
    Check("applied steps", applied.Count == expected.Length, $"{applied.Count}");
    foreach (var (step, i) in applied.Select((step, i) => (step, i)))
    {
        var echoed = Variant(step.Step);
        var ok = step.StepIndex == i && step.Output == expected.ElementAtOrDefault(i)
            && echoed == step.Kind?.ToString().ToLowerInvariant();
        Check($"  step {step.StepIndex}", ok, $"{step.Kind} (step echoed as {echoed}) -> \"{step.Output}\"");
    }

    // The map<string, long> becomes a class with no properties: every entry is in AdditionalData,
    // and the JSON numbers arrive as decimal.
    var stats = reply?.Stats ?? new();
    long? Stat(string key) => stats.AdditionalData.TryGetValue(key, out var value) ? Convert.ToInt64(value) : null;
    Check("stats", stats.AdditionalData.Count == 3 && Stat("chars_in") == 15 && Stat("chars_out") == 8 && Stat("steps") == 4,
        string.Join(", ", stats.AdditionalData.Select(kv => $"{kv.Key}={kv.Value} ({kv.Value.GetType().Name})")));
}

// Which variant of the union is set (an unknown one would only be in AdditionalData).
static string Variant(Beta.TransformUnion? step) => step switch
{
    { Reverse: not null } => "reverse",
    { Case: not null } => "case",
    { Replace: not null } => "replace",
    { Truncate: not null } => "truncate",
    { AdditionalData.Count: > 0 } => $"unknown {string.Join(",", step.AdditionalData.Keys)}",
    _ => "nothing",
};

// 3. typed errors. Kiota picks the exception type by HTTP status only, and smithy-openapi keeps
// one error shape per status, so for the 400/422 collisions the type can be a neighbour's.
// The real error name is always in the x-amzn-errortype header.
async Task Errors()
{
    // 422 on echo is OutputTooLarge in the client; ForbiddenWord's `word` lands in AdditionalData.
    await Expect<Alpha.OutputTooLargeResponseContent>("forbidden word", "ForbiddenWord",
        () => alpha.Echo.PostAsync(new() { Message = "top Secret plan" }),
        e => (Extra(e, "word") == "secret", $"word={Extra(e, "word")}, {e.MessageEscaped}"));

    // QuotaExceeded (429) is @retryable. Kiota's RetryHandler retries 429/503/504 by status (it
    // does not see @retryable), waits for Retry-After or Delay * 2^n seconds (it does not read
    // retry_after_ms), and when MaxRetry runs out it throws AggregateException rather than the
    // generated type. A per-request RetryHandlerOption counts the attempts and returns false on
    // the last one, so the response reaches the generated QuotaExceeded exception.
    var attempts = 0;
    const int maxRetries = 2;
    var retry = new RetryHandlerOption
    {
        Delay = 1,
        MaxRetry = maxRetries,
        ShouldRetry = (_, retries, _) => { attempts = retries + 1; return retries < maxRetries; },
    };
    await Expect<Alpha.QuotaExceededResponseContent>("quota", "QuotaExceeded",
        () => alpha.Echo.PostAsync(new() { Message = "trigger:quota" }, c => c.Options.Add(retry)),
        e => (e.RetryAfterMs == 1000 && attempts == maxRetries + 1, $"retry_after_ms={e.RetryAfterMs}, {attempts} attempts"));

    // 400 on echo is BadRequest in the client; ValidationError's field and reason are AdditionalData.
    // Kiota does not check @range (repeat 1..100) client-side, so repeat 0 reaches the server.
    await Expect<Alpha.BadRequestResponseContent>("repeat 0", "ValidationError",
        () => alpha.Echo.PostAsync(new() { Message = "hello i6", Repeat = 0 }),
        e => (Extra(e, "field") == "repeat", $"field={Extra(e, "field")}, reason={Extra(e, "reason")}"));

    // 400 on transform is TooManySteps in the client, which here is the right type.
    await Expect<Beta.TooManyStepsResponseContent>("17 steps", "TooManySteps",
        () => beta.Transform.PostAsync(new() { Text = "x", Steps = [.. Enumerable.Range(0, 17).Select(_ => new Beta.TransformUnion { Reverse = new() })] }),
        e => (e.Max == 16, $"max={e.Max}"));

    // 422 on transform is ResultTooLarge in the client; EmptyPattern shares its step_index member.
    await Expect<Beta.ResultTooLargeResponseContent>("empty pattern", "EmptyPattern",
        () => beta.Transform.PostAsync(new() { Text = "x", Steps = [new() { Replace = new() { From = "", To = "y" } }] }),
        e => (e.StepIndex == 0, $"step_index={e.StepIndex}"));
}

// Calls `call`, expecting the generated exception T with x-amzn-errortype `errorType`.
async Task Expect<T>(string what, string errorType, Func<Task> call, Func<T, (bool Ok, string Detail)> inspect)
    where T : ApiException
{
    try
    {
        await call();
        Check(what, false, "the request succeeded");
    }
    catch (T e)
    {
        var (ok, detail) = inspect(e);
        Check($"{what} -> {typeof(T).Name}", ok && ErrorType(e) == errorType,
            $"HTTP {e.ResponseStatusCode}, x-amzn-errortype {ErrorType(e)}: {detail}");
    }
}

static string? ErrorType(ApiException e) =>
    e.ResponseHeaders.TryGetValue("x-amzn-errortype", out var values) ? values.FirstOrDefault() : null;

// A member the generated type does not declare (it belongs to the colliding error shape).
static string? Extra(IAdditionalDataHolder e, string member) =>
    e.AdditionalData.TryGetValue(member, out var value) ? value.ToString() : null;
