using System.Net;
using I6Example.Tools;

// fetch-model: GET <proxy>/smithy.json over h2c (HTTP/2 prior knowledge) and store the body
// byte-for-byte as model/i6-api.smithy.json, the input of every generator in this repository.
// Usage: dotnet run --project tools/FetchModel -- [--proxy URL]
const string Usage = "usage: dotnet run --project tools/FetchModel -- [--proxy URL]   (default: $I6_PROXY_URL, else http://127.0.0.1:8080)";
var proxy = Environment.GetEnvironmentVariable("I6_PROXY_URL") is { Length: > 0 } env ? env : "http://127.0.0.1:8080";
for (var i = 0; i < args.Length; i++)
{
    if (args[i] == "--proxy" && i + 1 < args.Length)
    {
        proxy = args[++i];
    }
    else if (args[i].StartsWith("--proxy=", StringComparison.Ordinal))
    {
        proxy = args[i]["--proxy=".Length..];
    }
    else
    {
        await Console.Error.WriteLineAsync(args[i] is "-h" or "--help" ? Usage : $"fetch-model: unknown argument '{args[i]}'\n{Usage}");
        return args[i] is "-h" or "--help" ? 0 : 2;
    }
}

if (!Uri.TryCreate(proxy.TrimEnd('/') + "/", UriKind.Absolute, out var proxyUri) || proxyUri.Scheme != Uri.UriSchemeHttp)
{
    await Console.Error.WriteLineAsync($"fetch-model: proxy URL must be an absolute http:// URL (h2c), got '{proxy}'\n{Usage}");
    return 2;
}

var url = new Uri(proxyUri, "smithy.json");

// The proxy only speaks HTTP/2 with prior knowledge; HttpClient defaults to HTTP/1.1 (-> 505).
using var http = new HttpClient
{
    DefaultRequestVersion = HttpVersion.Version20,
    DefaultVersionPolicy = HttpVersionPolicy.RequestVersionExact,
    Timeout = TimeSpan.FromSeconds(10),
};

byte[] body;
try
{
    using var response = await http.GetAsync(url);
    if (response.StatusCode != HttpStatusCode.OK)
    {
        await Console.Error.WriteLineAsync($"fetch-model: GET {url} returned {(int)response.StatusCode} {response.ReasonPhrase}");
        return 1;
    }

    body = await response.Content.ReadAsByteArrayAsync();
}
catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
{
    await Console.Error.WriteLineAsync(
        $"fetch-model: cannot fetch {url}: {e.Message}\n  Is the platform running? Point --proxy or I6_PROXY_URL at the i6 proxy.");
    return 1;
}

if (ModelDocument.Problem(body) is { } problem)
{
    await Console.Error.WriteLineAsync($"fetch-model: {url} is not a Smithy JSON AST: {problem}");
    return 1;
}

var target = RepoLayout.ModelSnapshotPath();
await File.WriteAllBytesAsync(target, body);
Console.WriteLine($"fetch-model: wrote {target} ({body.Length} bytes from {url})");
return 0;
