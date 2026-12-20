using I6Example;
using I6Example.Cli;
using Microsoft.Kiota.Abstractions;
using EchoAlpha = I6Example.EchoAlpha;
using EchoBeta = I6Example.EchoBeta;

// i6-example [--proxy URL]: calls echo-alpha and echo-beta through the i6 proxy with the C#
// clients generated from the Smithy model (Smithy -> OpenAPI -> Kiota) and checks the answers.
// Exit codes: 0 all checks passed; 1 a check failed or the proxy is unreachable; 2 usage error.
CliOptions options;
try
{
    options = CliOptions.Parse(args, Environment.GetEnvironmentVariable(CliOptions.ProxyEnvironmentVariable));
}
catch (ArgumentException e)
{
    await Console.Error.WriteLineAsync($"i6-example: {e.Message}\n\n{CliOptions.Usage}");
    return 2;
}

if (options.ShowHelp)
{
    Console.WriteLine(CliOptions.Usage);
    return 0;
}

// The proxy speaks HTTP/2 cleartext with prior knowledge only; see H2c.cs.
using var http = H2c.CreateHttpClient();
var adapter = H2c.CreateRequestAdapter(options.ProxyUrl, http);
var alpha = new EchoAlpha.EchoAlphaClient(adapter);
var beta = new EchoBeta.EchoBetaClient(adapter);
var check = new Checks(Console.Out);
Console.WriteLine($"i6 example (.NET, Smithy -> OpenAPI -> Kiota) -> {options.ProxyUrl}");

try
{
    // echo-alpha: info, then echo with repeat 3.
    var alphaInfo = await alpha.EchoAlpha.Info.GetAsync();
    Console.WriteLine($"echo-alpha info: {alphaInfo?.Name} {alphaInfo?.Version}, instance {alphaInfo?.Instance}, up {alphaInfo?.UptimeMs} ms");
    check.Equal("echo-alpha info.name", "echo-alpha", alphaInfo?.Name);

    var echoRequest = new EchoAlpha.Models.EchoRequestContent { Message = "hello i6 ", Repeat = 3 };
    var echo = await alpha.EchoAlpha.Echo.PostAsync(echoRequest);
    Console.WriteLine($"echo: \"{echo?.Message}\" (served by {echo?.ServedBy}, instance {echo?.Instance})");
    check.Equal("echo.message", Expected.Repeated("hello i6 ", 3), echo?.Message);
    check.Equal("echo.repeated", 3L, echo?.Repeated);
    check.Equal("echo.served_by", "echo-alpha", echo?.ServedBy);

    // echo-beta: info, then reverse non-ASCII text with uppercase.
    var betaInfo = await beta.EchoBeta.Info.GetAsync();
    Console.WriteLine($"echo-beta info: {betaInfo?.Name} {betaInfo?.Version}, instance {betaInfo?.Instance}, up {betaInfo?.UptimeMs} ms");
    check.Equal("echo-beta info.name", "echo-beta", betaInfo?.Name);

    const string Text = "Grüße, i6 ✓";
    var reverseRequest = new EchoBeta.Models.ReverseRequestContent { Text = Text, Tags = ["dotnet", "kiota"], Uppercase = true };
    var reverse = await beta.EchoBeta.Reverse.PostAsync(reverseRequest);
    Console.WriteLine($"reverse: \"{reverse?.Reversed}\" (served by {reverse?.ServedBy}, instance {reverse?.Instance})");
    check.Equal("reverse.reversed", Expected.Reversed(Text, uppercase: true), reverse?.Reversed);
    check.True("reverse.tags", reverse?.Tags?.SequenceEqual(reverseRequest.Tags) == true, string.Join(", ", reverse?.Tags ?? []));
    check.Equal("reverse.char_count", Expected.ScalarCount(Text), reverse?.CharCount);
    check.Equal("reverse.served_by", "echo-beta", reverse?.ServedBy);

    // Typed error: repeat 0 is outside the modelled range 1..100. Kiota does not validate, the
    // platform answers 400, and the client throws the generated exception mapped to 400. The model
    // has two 400 errors (BadRequest, ClientError); OpenAPI keeps one, so that type is ClientError.
    try
    {
        _ = await alpha.EchoAlpha.Echo.PostAsync(new EchoAlpha.Models.EchoRequestContent { Message = "x", Repeat = 0 });
        check.True("repeat 0 rejected", ok: false, "the request succeeded");
    }
    catch (EchoAlpha.Models.ClientErrorResponseContent e)
    {
        var errorType = e.ResponseHeaders.TryGetValue("x-amzn-errortype", out var values) ? values.FirstOrDefault() : null;
        Console.WriteLine($"caught {e.GetType().Name}: HTTP {e.ResponseStatusCode}, code {e.Code}, message {e.MessageEscaped} (x-amzn-errortype: {Expected.ErrorShapeName(errorType)})");
        check.Equal("error status", 400, e.ResponseStatusCode);
        check.True("error.code", !string.IsNullOrEmpty(e.Code), $"\"{e.Code}\"");
        check.True("error.message", !string.IsNullOrEmpty(e.MessageEscaped), $"\"{e.MessageEscaped}\"");
    }
}
catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
{
    await Console.Error.WriteLineAsync($"i6-example: cannot reach the i6 proxy at {options.ProxyUrl} ({e.Message})\n"
        + $"  Is the platform running? Point --proxy or {CliOptions.ProxyEnvironmentVariable} at it.");
    return 1;
}
catch (ApiException e)
{
    await Console.Error.WriteLineAsync($"i6-example: unexpected HTTP {e.ResponseStatusCode} ({e.GetType().Name}) from {options.ProxyUrl}");
    return 1;
}

Console.WriteLine(check.Summary);
return check.Failures == 0 ? 0 : 1;
