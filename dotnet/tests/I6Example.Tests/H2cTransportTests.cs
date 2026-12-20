using I6Example.EchoAlpha;
using I6Example.EchoBeta;
using Microsoft.Kiota.Http.HttpClientLibrary.Middleware.Options;
using AlphaModels = I6Example.EchoAlpha.Models;
using BetaModels = I6Example.EchoBeta.Models;

namespace I6Example.Tests;

/// <summary>
/// The generated clients, wired through <see cref="H2c"/>, against an HTTP/2-only
/// cleartext Kestrel server: h2c prior knowledge, decoding, typed errors and the retry bound.
/// </summary>
public sealed class H2cTransportTests(FakeProxy proxy) : IClassFixture<FakeProxy>
{
    [Fact]
    public async Task GeneratedClientTalksH2cAndDecodesTheAnswer()
    {
        var ct = TestContext.Current.CancellationToken;
        using var http = H2c.CreateHttpClient();
        var client = new EchoAlphaClient(H2c.CreateRequestAdapter(proxy.BaseUrl, http));

        var echo = await client.EchoAlpha.Echo.PostAsync(new AlphaModels.EchoRequestContent { Message = "ab", Repeat = 3 }, cancellationToken: ct);

        Assert.NotNull(echo);
        Assert.Equal("ababab", echo.Message);
        Assert.Equal(3, echo.Repeated);
        Assert.Equal("echo-alpha", echo.ServedBy);
        Assert.All(proxy.Protocols, p => Assert.Equal("HTTP/2", p));
    }

    [Fact]
    public async Task PlainHttpClientIsRefusedByAnHttp2OnlyServer()
    {
        // What a user hits without H2c: HttpClient sends HTTP/1.1, which an HTTP/2-only server
        // refuses (Kestrel answers 400, the i6 proxy 505).
        using var http = new HttpClient();
        using var response = await http.GetAsync(new Uri(proxy.BaseUrl, "/echo-beta/info"), TestContext.Current.CancellationToken);
        Assert.Equal(new Version(1, 1), response.Version);
        Assert.False(response.IsSuccessStatusCode);
    }

    [Fact]
    public async Task Status400ThrowsTheGeneratedErrorType()
    {
        var ct = TestContext.Current.CancellationToken;
        using var http = H2c.CreateHttpClient();
        var client = new EchoAlphaClient(H2c.CreateRequestAdapter(proxy.BaseUrl, http));

        var error = await Assert.ThrowsAsync<AlphaModels.ClientErrorResponseContent>(
            () => client.EchoAlpha.Echo.PostAsync(new AlphaModels.EchoRequestContent { Message = "x", Repeat = 0 }, cancellationToken: ct));

        Assert.Equal(400, error.ResponseStatusCode);
        Assert.Equal("bad_request", error.Code);
        Assert.Equal("repeat must be between 1 and 100", error.MessageEscaped);
        Assert.Equal("repeat must be between 1 and 100", error.Message);
        // The server said BadRequest; the generated client has no such type (shares 400 with ClientError).
        Assert.Equal(["BadRequest"], error.ResponseHeaders["x-amzn-errortype"]);
    }

    [Fact]
    public async Task Status503ThrowsTheGeneratedTypeAtOnce()
    {
        var ct = TestContext.Current.CancellationToken;
        using var http = H2c.CreateHttpClient();
        var client = new EchoBetaClient(H2c.CreateRequestAdapter(proxy.BaseUrl, http));
        var before = proxy.UnavailableHits;

        var error = await Assert.ThrowsAsync<BetaModels.ServiceUnavailableResponseContent>(() => client.EchoBeta.Info.GetAsync(cancellationToken: ct));

        Assert.Equal(503, error.ResponseStatusCode);
        Assert.Equal("service_unavailable", error.Code);
        Assert.Equal(1, proxy.UnavailableHits - before);
    }

    [Fact]
    public async Task KiotaRetriesStayOnHttp2ButHideTheGeneratedErrorType()
    {
        // Why H2c turns retries off: after the last retry Kiota throws AggregateException, not the
        // generated ServiceUnavailable type. Also proves retried requests still go out as HTTP/2.
        var ct = TestContext.Current.CancellationToken;
        using var http = H2c.CreateHttpClient(retry: new RetryHandlerOption { MaxRetry = 1, Delay = 0 });
        var client = new EchoBetaClient(H2c.CreateRequestAdapter(proxy.BaseUrl, http));
        var before = proxy.UnavailableHits;

        var error = await Assert.ThrowsAsync<AggregateException>(() => client.EchoBeta.Info.GetAsync(cancellationToken: ct));

        Assert.StartsWith("Too many retries performed", error.Message, StringComparison.Ordinal);
        Assert.Equal(2, proxy.UnavailableHits - before);
        Assert.All(proxy.Protocols, p => Assert.Equal("HTTP/2", p));
    }
}
