using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace I6Example.Tests;

/// <summary>
/// In-process stand-in for the i6 proxy: Kestrel on loopback, cleartext, HTTP/2 only (so an
/// HTTP/1.1 client cannot talk to it, like the real proxy). Answers a few canned routes.
/// </summary>
public sealed class FakeProxy : IAsyncLifetime
{
    private WebApplication? app;

    /// <summary>Base URL, e.g. <c>http://127.0.0.1:41234</c>.</summary>
    public Uri BaseUrl { get; private set; } = new("http://127.0.0.1");

    /// <summary>Protocol of every request received, e.g. <c>HTTP/2</c>.</summary>
    public ConcurrentQueue<string> Protocols { get; } = new();

    /// <summary>Number of requests to the always-503 route.</summary>
    public int UnavailableHits => unavailableHits;

    private int unavailableHits;

    public async ValueTask InitializeAsync()
    {
        var builder = WebApplication.CreateSlimBuilder();
        _ = builder.Logging.ClearProviders();
        _ = builder.WebHost.ConfigureKestrel(o => o.Listen(IPAddress.Loopback, 0, l => l.Protocols = HttpProtocols.Http2));
        app = builder.Build();
        app.Use((context, next) =>
        {
            Protocols.Enqueue(context.Request.Protocol);
            return next(context);
        });
        _ = app.MapPost("/echo-alpha/echo", EchoAsync);
        _ = app.MapGet("/echo-beta/info", context =>
        {
            _ = Interlocked.Increment(ref unavailableHits);
            return WriteJsonAsync(context, 503, """{"code":"service_unavailable","message":"no healthy instance"}""", "ServiceUnavailable");
        });
        await app.StartAsync();
        var addresses = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()
            ?? throw new InvalidOperationException("Kestrel did not report its address");
        var address = addresses.Addresses.Single();
        BaseUrl = new Uri(address);
    }

    public async ValueTask DisposeAsync()
    {
        if (app is not null)
        {
            await app.DisposeAsync();
        }
    }

    private static async Task EchoAsync(HttpContext context)
    {
        using var body = await JsonDocument.ParseAsync(context.Request.Body);
        var message = body.RootElement.GetProperty("message").GetString() ?? string.Empty;
        var repeat = body.RootElement.TryGetProperty("repeat", out var r) ? r.GetInt32() : 1;
        if (repeat is < 1 or > 100)
        {
            await WriteJsonAsync(context, 400, """{"code":"bad_request","message":"repeat must be between 1 and 100"}""", "BadRequest");
            return;
        }

        var json = JsonSerializer.Serialize(new Dictionary<string, object>
        {
            ["message"] = string.Concat(Enumerable.Repeat(message, repeat)),
            ["repeated"] = repeat,
            ["served_by"] = "echo-alpha",
            ["instance"] = "fake-1",
        });
        await WriteJsonAsync(context, 200, json, errorType: null);
    }

    private static Task WriteJsonAsync(HttpContext context, int status, string json, string? errorType)
    {
        context.Response.StatusCode = status;
        context.Response.ContentType = "application/json";
        if (errorType is not null)
        {
            context.Response.Headers["x-amzn-errortype"] = errorType;
        }

        return context.Response.WriteAsync(json);
    }
}
