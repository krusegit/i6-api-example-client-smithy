namespace I6Example.Cli;

/// <summary>Parsed command line.</summary>
/// <param name="ProxyUrl">Base URL of the i6 proxy.</param>
/// <param name="ShowHelp">Whether only the usage text was requested.</param>
internal sealed record CliOptions(Uri ProxyUrl, bool ShowHelp)
{
    /// <summary>Proxy URL used when neither <c>--proxy</c> nor <c>I6_PROXY_URL</c> is given.</summary>
    public const string DefaultProxyUrl = "http://127.0.0.1:8080";

    /// <summary>Environment variable that overrides the default proxy URL.</summary>
    public const string ProxyEnvironmentVariable = "I6_PROXY_URL";

    /// <summary>Usage text.</summary>
    public const string Usage = """
        Usage: i6-example [--proxy URL]

        Calls echo-alpha and echo-beta through the i6 proxy with C# clients generated from the
        platform's Smithy model (Smithy -> OpenAPI -> Kiota), verifies the answers and shows how a
        modelled API error (HTTP 400) surfaces as a generated exception type.

          --proxy URL   proxy base URL (default: $I6_PROXY_URL, else http://127.0.0.1:8080)
          -h, --help    show this help
        """;

    /// <summary>Parses the arguments.</summary>
    /// <param name="args">Command-line arguments.</param>
    /// <param name="environmentProxy">Value of <c>I6_PROXY_URL</c>, if set.</param>
    /// <returns>The options.</returns>
    /// <exception cref="ArgumentException">The arguments are invalid.</exception>
    public static CliOptions Parse(IReadOnlyList<string> args, string? environmentProxy)
    {
        ArgumentNullException.ThrowIfNull(args);
        var proxy = string.IsNullOrWhiteSpace(environmentProxy) ? DefaultProxyUrl : environmentProxy;
        var help = false;
        for (var i = 0; i < args.Count; i++)
        {
            var arg = args[i];
            if (arg is "-h" or "--help")
            {
                help = true;
            }
            else if (arg == "--proxy")
            {
                proxy = i + 1 < args.Count ? args[++i] : throw new ArgumentException("--proxy needs a URL");
            }
            else if (arg.StartsWith("--proxy=", StringComparison.Ordinal))
            {
                proxy = arg["--proxy=".Length..];
            }
            else
            {
                throw new ArgumentException($"unknown argument '{arg}'");
            }
        }

        return new CliOptions(ParseProxyUrl(proxy), help);
    }

    /// <summary>Validates a proxy URL: absolute <c>http://</c> (the proxy speaks h2c, never TLS).</summary>
    /// <param name="value">The URL text.</param>
    /// <returns>The parsed URL.</returns>
    /// <exception cref="ArgumentException">Not an absolute http:// URL.</exception>
    public static Uri ParseProxyUrl(string value)
    {
        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttp)
        {
            throw new ArgumentException($"proxy URL must be an absolute http:// URL (h2c), got '{value}'");
        }

        return uri;
    }
}
