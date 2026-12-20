using System.Net;
using Microsoft.Kiota.Abstractions;
using Microsoft.Kiota.Abstractions.Authentication;
using Microsoft.Kiota.Bundle;
using EchoAlpha = I6Example.EchoAlpha;
using EchoBeta = I6Example.EchoBeta;

// Usage: dotnet run -- [--proxy URL]   (default: $I6_PROXY_URL, else http://127.0.0.1:8080)
var proxy = args is ["--proxy", var url] ? url
    : Environment.GetEnvironmentVariable("I6_PROXY_URL") is { Length: > 0 } env ? env
    : "http://127.0.0.1:8080";

// The i6 proxy speaks HTTP/2 over cleartext with prior knowledge only (HTTP/1.1 gets 505).
// HttpClient sends HTTP/1.1 by default, so ask for exactly HTTP/2 and hand the client to Kiota.
using var http = new HttpClient
{
    DefaultRequestVersion = HttpVersion.Version20,
    DefaultVersionPolicy = HttpVersionPolicy.RequestVersionExact,
    Timeout = TimeSpan.FromSeconds(10),
};
var adapter = new DefaultRequestAdapter(new AnonymousAuthenticationProvider(), httpClient: http) { BaseUrl = proxy.TrimEnd('/') };
var alpha = new EchoAlpha.EchoAlphaClient(adapter);
var beta = new EchoBeta.EchoBetaClient(adapter);

var failed = 0;
void Check(string what, bool ok, object? value)
{
    Console.WriteLine($"{(ok ? "ok  " : "FAIL")} {what}: {value}");
    failed += ok ? 0 : 1;
}

try
{
    var alphaInfo = await alpha.EchoAlpha.Info.GetAsync();
    Check("echo-alpha info", alphaInfo?.Name == "echo-alpha", $"{alphaInfo?.Name} {alphaInfo?.Version}, instance {alphaInfo?.Instance}");

    var echo = await alpha.EchoAlpha.Echo.PostAsync(new() { Message = "hello i6 ", Repeat = 3 });
    Check("echo", echo?.Message == "hello i6 hello i6 hello i6 " && echo.Repeated == 3 && echo.ServedBy == "echo-alpha",
        $"\"{echo?.Message}\" repeated {echo?.Repeated}, served by {echo?.ServedBy}");

    var betaInfo = await beta.EchoBeta.Info.GetAsync();
    Check("echo-beta info", betaInfo?.Name == "echo-beta", $"{betaInfo?.Name} {betaInfo?.Version}, instance {betaInfo?.Instance}");

    // Reversed by Unicode scalar value, then upper-cased with full case mapping: ß becomes SS.
    var reverse = await beta.EchoBeta.Reverse.PostAsync(new() { Text = "Grüße, i6 ✓", Tags = ["dotnet", "kiota"], Uppercase = true });
    Check("reverse", reverse?.Reversed == "✓ 6I ,ESSÜRG" && reverse.CharCount == 11 && reverse.Tags is ["dotnet", "kiota"] && reverse.ServedBy == "echo-beta",
        $"\"{reverse?.Reversed}\", {reverse?.CharCount} chars, tags [{string.Join(", ", reverse?.Tags ?? [])}], served by {reverse?.ServedBy}");

    // Typed error: repeat must be 1..100. Kiota does not validate, so the platform answers 400 and
    // the client throws the generated exception for 400. The model has two 400 errors (BadRequest,
    // ClientError); OpenAPI keeps one response per status, so that exception is ClientError.
    try
    {
        await alpha.EchoAlpha.Echo.PostAsync(new() { Message = "hello i6 ", Repeat = 0 });
        Check("repeat 0 rejected", false, "the request succeeded");
    }
    catch (EchoAlpha.Models.ClientErrorResponseContent e)
    {
        var errorType = e.ResponseHeaders.TryGetValue("x-amzn-errortype", out var values) ? values.FirstOrDefault() : null;
        Check($"repeat 0 -> {e.GetType().Name}", e.ResponseStatusCode == 400 && !string.IsNullOrEmpty(e.Code),
            $"HTTP {e.ResponseStatusCode}, {e.Code}: {e.MessageEscaped} (x-amzn-errortype: {errorType})");
    }
}
catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
{
    Console.Error.WriteLine($"cannot reach the i6 proxy at {proxy}: {e.Message}");
    Console.Error.WriteLine("Is the platform running? Pass --proxy URL or set I6_PROXY_URL.");
    return 1;
}
catch (ApiException e)
{
    Console.Error.WriteLine($"unexpected HTTP {e.ResponseStatusCode} ({e.GetType().Name}) from {proxy}");
    return 1;
}

Console.WriteLine(failed == 0 ? "All checks passed." : $"{failed} check(s) FAILED.");
return failed == 0 ? 0 : 1;
