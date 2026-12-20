using System.Diagnostics;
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
// The adapter drops a trailing '/' from BaseUrl itself.
using var adapter = new DefaultRequestAdapter(new AnonymousAuthenticationProvider()) { BaseUrl = baseUrl };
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

// 3. typed errors. Kiota picks the exception type by HTTP status, and every modeled status of an
// operation now has exactly one error shape, so each error arrives as its own generated class
// with typed members. Code is the body's `code` member, i.e. the error's name.
async Task Errors()
{
    await Expect<Alpha.ForbiddenWordResponseContent>("forbidden word",
        () => alpha.Echo.PostAsync(new() { Message = "top Secret plan" }),
        e => (e is { Code: "ForbiddenWord", Word: "secret" }, $"word={e.Word}, {e.MessageEscaped}"));

    // QuotaExceeded (429) is @retryable. Kiota's RetryHandler retries 429/503/504 by status (it
    // does not see @retryable) and waits as long as the platform's Retry-After header says (1 s),
    // but when MaxRetry runs out it throws AggregateException rather than the generated type. A
    // per-request RetryHandlerOption counts the attempts and returns false on the last one, so
    // the response reaches the generated QuotaExceeded exception.
    var attempts = 0;
    const int maxRetries = 2;
    var retry = new RetryHandlerOption
    {
        MaxRetry = maxRetries,
        ShouldRetry = (_, retries, _) => { attempts = retries + 1; return retries < maxRetries; },
    };
    var clock = Stopwatch.StartNew();
    await Expect<Alpha.QuotaExceededResponseContent>("quota",
        () => alpha.Echo.PostAsync(new() { Message = "trigger:quota" }, c => c.Options.Add(retry)),
        e => (e is { Code: "QuotaExceeded", RetryAfterMs: 1000 } && attempts == maxRetries + 1,
            $"retry_after_ms={e.RetryAfterMs}, {attempts} attempts in {clock.Elapsed.TotalSeconds:0.0} s"));

    // Kiota does not check @range (repeat 1..100) or @length client-side, so these reach the server.
    await Expect<Alpha.ValidationErrorResponseContent>("repeat 0",
        () => alpha.Echo.PostAsync(new() { Message = "hello i6", Repeat = 0 }),
        e => (e is { Code: "ValidationError", Field: "repeat" }, $"field={e.Field}, reason={e.Reason}"));

    await Expect<Beta.ValidationErrorResponseContent>("17 steps",
        () => beta.Transform.PostAsync(new() { Text = "x", Steps = [.. Enumerable.Range(0, 17).Select(_ => new Beta.TransformUnion { Reverse = new() })] }),
        e => (e is { Code: "ValidationError", Field: "steps" }, $"field={e.Field}, reason={e.Reason}"));

    await Expect<Beta.ValidationErrorResponseContent>("empty pattern",
        () => beta.Transform.PostAsync(new() { Text = "x", Steps = [new() { Reverse = new() }, new() { Replace = new() { From = "", To = "y" } }] }),
        e => (e is { Code: "ValidationError", Field: "steps[1].replace.from" }, $"field={e.Field}, reason={e.Reason}"));

    // Each replace multiplies the length by 64: step 1 would produce 40960 characters.
    await Expect<Beta.ResultTooLargeResponseContent>("result too large",
        () => beta.Transform.PostAsync(new()
        {
            Text = "xxxxxxxxxx",
            Steps = [new() { Replace = new() { From = "x", To = new('y', 64) } }, new() { Replace = new() { From = "y", To = new('z', 64) } }],
        }),
        e => (e is { Code: "ResultTooLarge", StepIndex: 1, MaxChars: 10000 }, $"step_index={e.StepIndex}, max_chars={e.MaxChars}"));

    // An error the operation does not declare has no generated class: Kiota throws a plain
    // ApiException with the status and headers (the body is not kept). Info declares no 400, and
    // the platform answers an empty path segment with a 400 ValidationError. The adapter trims a
    // trailing '/' from BaseUrl, so the generated builder's WithUrl is used to send that path.
    try
    {
        await alpha.Info.WithUrl($"{adapter.BaseUrl}/echo-alpha//info").GetAsync();
        Check("unknown error", false, "the request succeeded");
    }
    catch (ApiException e) when (e.GetType() == typeof(ApiException))
    {
        Check("unknown error -> ApiException", e.ResponseStatusCode == 400 && ErrorType(e) == "ValidationError",
            $"HTTP {e.ResponseStatusCode}, x-amzn-errortype {ErrorType(e)}: {e.Message}");
    }
}

// Calls `call`, expecting the generated exception T.
async Task Expect<T>(string what, Func<Task> call, Func<T, (bool Ok, string Detail)> inspect)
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
        Check($"{what} -> {typeof(T).Name}", ok, $"HTTP {e.ResponseStatusCode}: {detail}");
    }
}

// The error name the platform sends in a header; only needed when there is no generated class.
static string? ErrorType(ApiException e) =>
    e.ResponseHeaders.TryGetValue("x-amzn-errortype", out var values) ? values.FirstOrDefault() : null;
