# .NET example — Smithy → OpenAPI → Kiota

> **Generator path: Smithy → OpenAPI → Microsoft Kiota.** There is no official Smithy code
> generator for C#, so the platform's Smithy model is converted to OpenAPI 3 with the official
> `smithy-openapi` plugin, and the C# clients are generated from that with Kiota, a mainstream
> OpenAPI generator. The only input is the Smithy model the platform serves
> (`model/i6-api.smithy.json`). [Why](#why-smithy--openapi)

The whole example is [`example/Program.cs`](example/Program.cs) (77 lines). Its core:

```csharp
using EchoAlpha = I6Example.EchoAlpha;
using EchoBeta = I6Example.EchoBeta;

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

var echo = await alpha.EchoAlpha.Echo.PostAsync(new() { Message = "hello i6 ", Repeat = 3 });
var reverse = await beta.EchoBeta.Reverse.PostAsync(new() { Text = "Grüße, i6 ✓", Tags = ["dotnet", "kiota"], Uppercase = true });

try
{
    await alpha.EchoAlpha.Echo.PostAsync(new() { Message = "hello i6 ", Repeat = 0 });
}
catch (EchoAlpha.Models.ClientErrorResponseContent e)   // generated exception for HTTP 400
{
    Console.WriteLine($"HTTP {e.ResponseStatusCode}, {e.Code}: {e.MessageEscaped}");
}
```

The full file also reads `--proxy URL` / `I6_PROXY_URL` (default `http://127.0.0.1:8080`), checks
the answers (`ok`/`FAIL` per call), and exits 1 if a check fails or the proxy can't be reached.

## Use it in your own project

```sh
dotnet new console -n MyApp
cp example/Program.cs MyApp/Program.cs
dotnet add MyApp reference clients/I6Example.Clients.csproj   # or copy clients/ into your repo first
dotnet run --project MyApp -- --proxy http://127.0.0.1:8080
```

`clients/I6Example.Clients.csproj` is a class library holding both generated clients
(`I6Example.EchoAlpha.EchoAlphaClient`, `I6Example.EchoBeta.EchoBetaClient`) and the Kiota
runtime, `Microsoft.Kiota.Bundle` 2.2.0. Your project gets the runtime through the reference,
so you don't add any packages yourself.

## Run

Needs the .NET 10 SDK.

```sh
dotnet run --project example                               # proxy from $I6_PROXY_URL, else http://127.0.0.1:8080
dotnet run --project example -- --proxy http://127.0.0.1:18612
```

```
ok   echo-alpha info: echo-alpha 0.1.0, instance 8e9850e8b58da5284783abe9b78aec2b
ok   echo: "hello i6 hello i6 hello i6 " repeated 3, served by echo-alpha
ok   echo-beta info: echo-beta 0.1.0, instance c02253f841332098a70f56ab773e0449
ok   reverse: "✓ 6I ,ESSÜRG", 11 chars, tags [dotnet, kiota], served by echo-beta
ok   repeat 0 -> ClientErrorResponseContent: HTTP 400, bad_request: invalid request body at `repeat`: must be at least 1, got 0 (x-amzn-errortype: BadRequest)
All checks passed.
```

When the platform is down (about 0.3 s, exit code 1):

```
cannot reach the i6 proxy at http://127.0.0.1:1: Connection refused (127.0.0.1:1)
Is the platform running? Pass --proxy URL or set I6_PROXY_URL.
```

Both projects use the stock `dotnet new` settings plus `RestorePackagesWithLockFile`, so
`packages.lock.json` pins every package. The generated code builds with 0 warnings. No solution
file is needed because `example` references `clients` directly.

## Regenerate / fetch the model

The tooling lives in [`../tools/dotnet`](../tools/dotnet/README.md):

```sh
dotnet run --project tools/dotnet -- fetch-model [--proxy URL]   # GET /smithy.json (h2c) -> model/i6-api.smithy.json
dotnet run --project tools/dotnet -- generate                    # Smithy -> OpenAPI -> Kiota -> dotnet/clients/
```

`generate` runs the shared Gradle build (`model/gradlew -q :openapi:smithyBuild`; `gradlew.bat`
on Windows). It copies the two OpenAPI documents verbatim to `tools/dotnet/openapi/`, runs Kiota
1.40.0 (a local tool, `tools/dotnet/.config/dotnet-tools.json`) with `--clean-output` for each
API, and writes `clients/I6Example.Clients.csproj`. Running it twice gives no diff. The OpenAPI
documents are an intermediate codegen artifact, so they live with the tooling. Kiota's
`kiota-lock.json` points at them. Versions: Smithy CLI / smithy-openapi 1.75.1 (Gradle 9.9.4,
smithy-gradle-plugin 1.5.0), Kiota 1.40.0, Microsoft.Kiota.Bundle 2.2.0.

smithy-openapi settings (`model/codegen/openapi/smithy-build.json`) are one projection per
service plus `"useIntegerType": true`. Without it, Smithy `Integer`/`Long` become `type: number`,
which is `double` in C#.

## Why Smithy → OpenAPI

smithy-lang publishes Smithy code generators for Java, Kotlin, Swift, Rust, TypeScript, Python,
Ruby and PHP. There is none for C#/.NET, and the AWS SDK for .NET is not generated with a public
Smithy generator. The only active public Smithy → C# generator is the community project
[NSmithy (thomaslaich/smithy-dotnet)](https://github.com/thomaslaich/smithy-dotnet) (MIT, v0.25.0,
preview, single maintainer). It supports restJson1 clients and `HttpClient` injection, and maps
errors by `X-Amzn-Errortype`. In a throwaway trial it generated per-shape exception types (incl.
`BadRequest`) from this model without errors. It is not used because it is neither official nor
mainstream, but it is the one to watch for a header-aware C# client.

## h2c

Kiota's `DefaultRequestAdapter` creates its own `HttpClient` when you don't pass one, and that
client sends HTTP/1.1, which the proxy answers with 505. So the example passes in an `HttpClient`
set to `DefaultRequestVersion = 2.0` with `RequestVersionExact`. That works because it is a plain
`HttpClient`, without Kiota's middleware chain (`KiotaClientFactory`). That chain has two traps
for an h2c-only server:

- the retry and redirect handlers re-create the request for each new attempt without copying
  `HttpRequestMessage.Version`, so a retried request goes out as HTTP/1.1;
- when retries run out, the retry handler throws `AggregateException("Too many retries performed…")`
  instead of the generated error type.

If you want Kiota's middleware, add a last `DelegatingHandler` that sets `request.Version` and
`VersionPolicy`, and set `RetryHandlerOption { MaxRetry = 0 }` or expect `AggregateException`.

## Findings

**Caused by the served model**

1. **Two error shapes per status code.** `BadRequest` and `ClientError` are both
   `@httpError(400)`; `InternalError` and `ServerError` are both `@httpError(500)`. OpenAPI has
   one response per status code. With default settings smithy-openapi 1.75.1 keeps the last one
   listed, without any warning. `BadRequest` and `InternalError` disappear, and every 400 throws
   the generated `ClientErrorResponseContent`, as the run above shows (`x-amzn-errortype: BadRequest`).
   The documented `"onErrorStatusConflict": "oneOf"` is worse with Kiota 1.40.0, which then drops
   the 400/500 error mapping entirely:
   ```
   OpenAPI warning: #/ - The schema Echo400ErrorResponseContent is a polymorphic type but does not define a discriminator. This will result in serialization errors.
   warn: Kiota.Builder.KiotaBuilder[15504111]
         Could not create error type for 400 in Echo
   ```
2. **`x-amzn-errortype` is ignored.** restJson1 identifies the error by that header; an OpenAPI
   client only sees the status code. The header is still readable from `ApiException.ResponseHeaders`.

**Generator / tooling only**

- smithy-gradle-plugin 1.5.0 does not track `"sources"` in `smithy-build.json` as a task input,
  so `smithyBuild` stayed `UP-TO-DATE` after the model changed. This is fixed in
  `model/codegen/openapi/build.gradle.kts`.
- The Kiota middleware problems with h2c are described above.
- Every Kiota run warns `A servers entry (v3) … was not present in the OpenAPI description`.
  Smithy-derived OpenAPI has no `servers`, so the base URL is set on the adapter.
- Calls are built from URL paths (`alpha.EchoAlpha.Echo.PostAsync`), not operation names.
  Model names come from smithy-openapi (`EchoRequestContent`, `ClientErrorResponseContent`).
  The error's `message` member becomes `MessageEscaped`, because `ApiException.Message` already
  exists.
- Range constraints (`repeat` 1..100) are not validated client-side, so `repeat: 0` reaches the
  server.
- .NET upper-casing is 1:1 only (`"ß".ToUpperInvariant() == "ß"`). The expected `"✓ 6I ,ESSÜRG"`
  follows Unicode full case mapping (ß → SS), which is what the platform returns.
