using System.Diagnostics.CodeAnalysis;
using System.Net;
using Microsoft.Kiota.Abstractions;
using Microsoft.Kiota.Abstractions.Authentication;
using Microsoft.Kiota.Bundle;
using Microsoft.Kiota.Http.HttpClientLibrary;
using Microsoft.Kiota.Http.HttpClientLibrary.Middleware.Options;

namespace I6Example;

/// <summary>
/// HTTP/2 cleartext (h2c, prior knowledge) setup for the Kiota-generated clients.
/// </summary>
/// <remarks>
/// <para>
/// The i6 proxy speaks HTTP/2 over cleartext with prior knowledge only: no TLS, no HTTP/1.1
/// Upgrade, and an HTTP/1.1 request is answered with 505. <see cref="HttpClient"/> sends HTTP/1.1
/// by default, and Kiota's <see cref="DefaultRequestAdapter"/> creates such a client when none is
/// passed in.
/// </para>
/// <para>
/// Setting <see cref="HttpClient.DefaultRequestVersion"/> is not enough on its own: Kiota's retry
/// and redirect handlers re-create the request for every new attempt without copying
/// <see cref="HttpRequestMessage.Version"/>, so a retried request goes out as HTTP/1.1. A last
/// handler in the chain pins every request, retries included, to HTTP/2.
/// </para>
/// <para>
/// Kiota retries 429/503/504 three times, 3 s apart (or per Retry-After) by default, and when the
/// retries run out it throws <see cref="AggregateException"/> ("Too many retries performed")
/// instead of the generated error type for that status. Retries are therefore off by default
/// here: a 503 from the proxy surfaces at once as the generated <c>ServiceUnavailable</c> type,
/// and the timeouts keep an unreachable platform from stalling the caller.
/// </para>
/// </remarks>
public static class H2c
{
    /// <summary>Upper bound for opening the TCP connection.</summary>
    public static readonly TimeSpan ConnectTimeout = TimeSpan.FromSeconds(3);

    /// <summary>Upper bound for one call through a generated client, retries included.</summary>
    public static readonly TimeSpan RequestTimeout = TimeSpan.FromSeconds(8);

    /// <summary>Creates an <see cref="HttpClient"/> with Kiota's default middleware that only speaks HTTP/2.</summary>
    /// <param name="transport">Innermost handler; defaults to a <see cref="SocketsHttpHandler"/>.</param>
    /// <param name="retry">Kiota retry settings; defaults to no retries (see remarks).</param>
    /// <returns>The client; it owns the handler chain.</returns>
    [SuppressMessage("Reliability", "CA2000:Dispose objects before losing scope", Justification = "The returned HttpClient owns and disposes the handler chain.")]
    public static HttpClient CreateHttpClient(HttpMessageHandler? transport = null, RetryHandlerOption? retry = null)
    {
        retry ??= new RetryHandlerOption { MaxRetry = 0 };
        var handlers = KiotaClientFactory.CreateDefaultHandlers([retry]);
        handlers.Add(new Http2OnlyHandler());
        var http = KiotaClientFactory.Create(handlers, transport ?? new SocketsHttpHandler { ConnectTimeout = ConnectTimeout });
        http.DefaultRequestVersion = HttpVersion.Version20;
        http.DefaultVersionPolicy = HttpVersionPolicy.RequestVersionExact;
        http.Timeout = RequestTimeout;
        return http;
    }

    /// <summary>Creates the request adapter that the generated clients take in their constructor.</summary>
    /// <param name="proxyBaseUrl">Proxy root, e.g. <c>http://127.0.0.1:8080</c>.</param>
    /// <param name="httpClient">From <see cref="CreateHttpClient"/>; the caller owns it.</param>
    /// <returns>An adapter whose base URL is the proxy (the OpenAPI documents have no <c>servers</c>).</returns>
    public static IRequestAdapter CreateRequestAdapter(Uri proxyBaseUrl, HttpClient httpClient)
    {
        ArgumentNullException.ThrowIfNull(proxyBaseUrl);
        ArgumentNullException.ThrowIfNull(httpClient);
        return new DefaultRequestAdapter(new AnonymousAuthenticationProvider(), httpClient: httpClient)
        {
            BaseUrl = proxyBaseUrl.GetLeftPart(UriPartial.Path).TrimEnd('/'),
        };
    }

    /// <summary>Sends every request, including ones re-created by retry/redirect, as exactly HTTP/2.</summary>
    private sealed class Http2OnlyHandler : DelegatingHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            request.Version = HttpVersion.Version20;
            request.VersionPolicy = HttpVersionPolicy.RequestVersionExact;
            return base.SendAsync(request, cancellationToken);
        }
    }
}
