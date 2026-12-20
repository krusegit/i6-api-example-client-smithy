# .NET example — Smithy → OpenAPI → Kiota

> **Generator path: Smithy → OpenAPI → Microsoft Kiota.** There is no official Smithy code
> generator for C#, so the platform's Smithy model is converted to OpenAPI 3 with the official
> `smithy-openapi` plugin, and the C# clients are generated from that with Kiota, a mainstream
> OpenAPI generator. The only input is the Smithy model the platform serves
> (`model/i6-api.smithy.json`). [Why](#why-smithy--openapi)

The whole example is [`example/Program.cs`](example/Program.cs) (187 lines). It uses Kiota's
default `HttpClient` and middleware, with nothing transport-specific. Its core:

```csharp
using var adapter = new DefaultRequestAdapter(new AnonymousAuthenticationProvider()) { BaseUrl = baseUrl.TrimEnd('/') };
var alpha = new EchoAlphaClient(adapter).EchoAlpha;
var beta = new EchoBetaClient(adapter).EchoBeta;

var reply = await alpha.Echo.PostAsync(new() { Message = "hello i6 ", Repeat = 2, Style = Alpha.EchoStyle.Shout });

var result = await beta.Transform.PostAsync(new()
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

try
{
    await alpha.Echo.PostAsync(new() { Message = "hello i6", Repeat = 0 });
}
catch (Alpha.BadRequestResponseContent e)   // Kiota's exception for HTTP 400 on echo
{
    // The real error is ValidationError (x-amzn-errortype); its field/reason are in AdditionalData.
    Console.WriteLine($"{ErrorType(e)}: {e.AdditionalData["field"]} {e.AdditionalData["reason"]}");
}
```

The full file also calls echo with only `message` (printing the JSON Kiota sends), prints every
applied step and the `stats` map, and catches ForbiddenWord, QuotaExceeded, ValidationError,
TooManySteps and EmptyPattern, each as a generated exception type. It checks every answer
(`ok`/`FAIL` per line) and exits 1 if a check fails or the platform can't be reached.

## Use it in your own project

```sh
dotnet new console -n MyApp
cp example/Program.cs MyApp/Program.cs
dotnet add MyApp reference clients/I6Example.Clients.csproj   # or copy clients/ into your repo first
dotnet run --project MyApp -- https://localhost:8443
```

`clients/I6Example.Clients.csproj` is a class library holding both generated clients
(`I6Example.EchoAlpha.EchoAlphaClient`, `I6Example.EchoBeta.EchoBetaClient`) and the Kiota
runtime, `Microsoft.Kiota.Bundle` 2.2.0. Your project gets the runtime through the reference,
so you don't add any packages yourself.

## Run

Needs the .NET 10 SDK. The base URL is the first argument, else `$I6_BASE_URL`, else
`https://localhost:8443`. If the platform's certificate comes from a private CA, point the
standard `SSL_CERT_FILE` variable at the CA bundle; .NET on Linux reads it. Nothing in the code
loads a CA or turns verification off. (On Windows and macOS, add the CA to the OS trust store.)

```sh
SSL_CERT_FILE=/path/to/ca.pem dotnet run --project example -- https://localhost:8443
dotnet run --project example -- http://127.0.0.1:8443   # cleartext works too
```

```
     sending {"message":"hello i6","repeat":1}
ok   echo (defaults): "hello i6" repeated 1, style Plain, served by echo-alpha (c56a876593ca747b2db91d61e6a296d7)
ok   echo (shout, repeat 2): "HELLO I6 HELLO I6 " repeated 2, style Shout
ok   transform: "DLR0W 6I", served by echo-beta
ok   applied steps: 4
ok     step 0: Reverse (step echoed as reverse) -> "dlrow 6i ,olleH"
ok     step 1: Case (step echoed as case) -> "DLROW 6I ,OLLEH"
ok     step 2: Replace (step echoed as replace) -> "DLR0W 6I ,0LLEH"
ok     step 3: Truncate (step echoed as truncate) -> "DLR0W 6I"
ok   stats: chars_in=15 (Decimal), chars_out=8 (Decimal), steps=4 (Decimal)
ok   forbidden word -> OutputTooLargeResponseContent: HTTP 422, x-amzn-errortype ForbiddenWord: word=secret, the message contains the forbidden word `secret`
ok   quota -> QuotaExceededResponseContent: HTTP 429, x-amzn-errortype QuotaExceeded: retry_after_ms=1000, 3 attempts
ok   repeat 0 -> BadRequestResponseContent: HTTP 400, x-amzn-errortype ValidationError: field=repeat, reason=must be at least 1, got 0
ok   17 steps -> TooManyStepsResponseContent: HTTP 400, x-amzn-errortype TooManySteps: max=16
ok   empty pattern -> ResultTooLargeResponseContent: HTTP 422, x-amzn-errortype EmptyPattern: step_index=0
All checks passed.
```

The quota check takes about 2 s (two retries, 1 s apart, as `Retry-After` says). When the platform is down
(exit code 1), or the CA isn't trusted:

```
cannot reach the i6 platform at https://localhost:38499: Connection refused (localhost:38499)
cannot reach the i6 platform at https://localhost:8443: The SSL connection could not be established, see inner exception. (The remote certificate is invalid because of errors in the certificate chain: PartialChain)
```

Both projects use the stock `dotnet new` settings plus `RestorePackagesWithLockFile` and
`TreatWarningsAsErrors`, so `packages.lock.json` pins every package. The generated code builds
with 0 warnings (`dotnet build example -warnaserror`). No solution file is needed because
`example` references `clients` directly.

## Regenerate / fetch the model

The tooling lives in [`../tools/dotnet`](../tools/dotnet/README.md):

```sh
dotnet run --project tools/dotnet -- fetch-model [BASE_URL]   # GET <base>/smithy.json -> model/i6-api.smithy.json
dotnet run --project tools/dotnet -- generate                 # Smithy -> OpenAPI -> Kiota -> dotnet/clients/
```

`generate` runs the shared Gradle build (`model/gradlew -q :openapi:smithyBuild`; `gradlew.bat`
on Windows). It copies the two OpenAPI documents verbatim to `tools/dotnet/openapi/`, runs Kiota
1.40.0 (a local tool, `tools/dotnet/.config/dotnet-tools.json`) with `--clean-output` for each
API, and writes `clients/I6Example.Clients.csproj`. Running it twice gives no diff. The OpenAPI
documents are an intermediate codegen artifact, so they live with the tooling. Kiota's
`kiota-lock.json` points at them. Versions: Smithy CLI / smithy-openapi 1.75.1 (Gradle 9.9.4,
smithy-gradle-plugin 1.5.0), Kiota 1.40.0, Microsoft.Kiota.Bundle 2.2.0.

smithy-openapi settings (`model/codegen/openapi/smithy-build.json`): one projection per service,
plus two standard options:

- `"useIntegerType": true`. Without it, Smithy `Integer`/`Long` become `type: number`, which is
  `double` in C#.
- `"unionStrategy": "structure"`. The default (`oneOf`) makes `TransformUnion` a `oneOf` with no
  discriminator. Kiota warns `The schema TransformUnion is a polymorphic type but does not define
  a discriminator`, generates `TransformUnionMember1..4` wrappers, and can send steps but not read
  them: every `applied[].step` came back with all four members null. With `structure` the union is
  a class with one nullable property per variant (`Reverse`, `Case`, `Replace`, `Truncate`), and
  steps work both ways. The cost: nothing stops you from setting two variants (both are sent).

## Why Smithy → OpenAPI

smithy-lang publishes Smithy code generators for Java, Kotlin, Swift, Rust, TypeScript, Python,
Ruby and PHP. There is none for C#/.NET, and the AWS SDK for .NET is not generated with a public
Smithy generator. The only active public Smithy → C# generator is the community project
[NSmithy (thomaslaich/smithy-dotnet)](https://github.com/thomaslaich/smithy-dotnet) (MIT,
preview, single maintainer). It supports restJson1 clients and maps errors by `X-Amzn-Errortype`.
It is not used here because it is neither official nor mainstream, but it is the one to watch for
a header-aware C# client.

## Findings

Observed live against the platform unless marked "by inspection" (of the generated code or of
the OpenAPI documents).

**Typed errors: one exception class per status code, not per error shape.**
Every error shape that survives the conversion is a generated exception (`…ResponseContent :
ApiException`), and Kiota picks it by HTTP status alone; `x-amzn-errortype` and the body's `code`
are ignored. OpenAPI has one response per status, and smithy-openapi 1.75.1 silently keeps one
shape per status per operation (by inspection of `tools/dotnet/openapi/*.json`):

| Operation | Status | Error shapes in the model | Generated exception | Members of the others |
|---|---|---|---|---|
| echo | 400 | ValidationError, BadRequest | `BadRequestResponseContent` | ValidationError's `field`, `reason` → `AdditionalData` |
| echo | 422 | ForbiddenWord, OutputTooLarge | `OutputTooLargeResponseContent` | ForbiddenWord's `word` → `AdditionalData` |
| transform | 400 | ValidationError, BadRequest, TooManySteps | `TooManyStepsResponseContent` | ValidationError and BadRequest arrive as TooManySteps (`Max` null; `field`, `reason` → `AdditionalData`) |
| transform | 422 | EmptyPattern, ResultTooLarge | `ResultTooLargeResponseContent` | EmptyPattern's `step_index` fills `StepIndex` (same name) |
| reverse | 400 | ValidationError, BadRequest | `BadRequestResponseContent` | as for echo |

So there is no `ValidationErrorResponseContent`, `ForbiddenWordResponseContent` or
`EmptyPatternResponseContent`. To tell the errors apart, catch the status's exception and read
`ResponseHeaders["x-amzn-errortype"]`, as the example does; members the class lacks are in
`AdditionalData` (strings as `string`, numbers as `decimal`).

smithy-openapi's only other setting for this, `"onErrorStatusConflict": "oneOf"` (re-tested with
Kiota 1.40.0), is worse: it emits `Echo400ErrorResponseContent = oneOf [ValidationError,
BadRequest]` etc. without a discriminator, and Kiota then drops those statuses altogether, so
400 and 422 throw a bare `ApiException`:
```
OpenAPI warning: #/ - The schema Echo400ErrorResponseContent is a polymorphic type but does not define a discriminator. This will result in serialization errors.
warn: Kiota.Builder.KiotaBuilder[15504111]
      Could not create error type for 400 in Echo
```
(the same for 422 in Echo, 400 in Reverse, and 400/422 in Transform). The default is kept.

**@retryable: not seen; Kiota retries 429/503/504 by status.** `@retryable` does not survive
into OpenAPI. Kiota's default `RetryHandler` retries any 429, 503 or 504, including POST
(`RetryUnprocessedMutationsOnly` is false by default). It doesn't read `retry_after_ms`, but the
platform also sends `Retry-After: 1` with `QuotaExceeded`, and Kiota waits exactly that long
instead of `Delay * 2^n` seconds (3, 6, 12 by default; a per-request `Delay` is ignored too). With
the defaults, `trigger:quota` is now sent 4 times over about 3 s, 1 s apart (before the header:
21 s). When `MaxRetry` runs out, Kiota still throws `AggregateException("Too many retries
performed…")` whose inner exceptions are plain `ApiException`s, not
`QuotaExceededResponseContent`, so the default isn't enough for the typed-error demo. Retries also
add a `Retry-Attempt` header. The example passes a per-request `RetryHandlerOption` (MaxRetry 2)
whose `ShouldRetry` delegate counts the attempts and returns false on the last one, so the
response reaches the generated exception. It made 3 attempts, which the proxy log confirms: 3
POSTs answered 429, 1 s apart. (It used to set `Delay = 1` as well, to keep the 3/6 s default
waits out of the example; the header made that unnecessary.)

The `Retry-After` and `x-amzn-errortype` response headers are declared in the platform's own
OpenAPI documents, but not in the Smithy model (intentionally), and this client is generated from
OpenAPI that smithy-openapi produces from the Smithy model. So neither header is in
`tools/dotnet/openapi/*.json` or the Kiota client; Kiota's `RetryHandler` reads `Retry-After` from
the response at run time regardless.

**Enums.** `EchoStyle`, `CaseStyle` and `StepKind` are C# enums with `[EnumMember]` wire names.
An unknown value in a response becomes `null`, and the raw string is lost (it is not kept in
`AdditionalData`; tested offline with Kiota's `JsonParseNode`).

**Unions** (with `unionStrategy: structure`, see above). A step serializes as
`{"reverse":{}}`, `{"case":{"style":"upper"}}` etc., and `applied[].step` deserializes into the
right property. An unknown variant in a response leaves all four properties null and lands in
`TransformUnion.AdditionalData` as an `UntypedObject`; an unknown `kind` is null (tested offline).

**Maps.** `map<string, long>` (`stats`) becomes `TransformOutputStatsMap`, a class with no
properties: every entry is in `AdditionalData`, typed `object` and holding `decimal`.

**Defaults.** `repeat` (`default: 1`) is set in the generated constructor, so it is always sent:
`{"message":"hello i6","repeat":1}`. `style` (`default: "plain"`) is not: smithy-openapi writes it
as `allOf: [$ref EchoStyle, {default: plain}]`, which Kiota doesn't turn into an initializer, so
`style` is omitted and the server applies its default (by inspection; the sent JSON is printed
live).

**Nullability and constraints.** Every generated property is nullable (`string?`, `long?`,
`EchoStyle?`); `required` isn't enforced. `@range` and `@length` are not checked client-side
(by inspection), so `repeat: 0` reaches the server.

**Transport.** Kiota's default `HttpClient` (`KiotaClientFactory`) sets
`DefaultRequestVersion = 2.0` with `RequestVersionOrLower`. Observed with a test
`DelegatingHandler` added to `KiotaClientFactory.CreateDefaultHandlers()` (not part of the
example): on `https://` it negotiates HTTP/2 through ALPN; on `http://` it uses HTTP/1.1, since
.NET does not try h2c without `RequestVersionExact`. Kiota's retry handler clones a request
without its `Version`, so retries go out as HTTP/1.1 even on `https://`; the server accepts both,
so it is harmless here. Kiota doesn't read the restJson1 `http` list (OpenAPI has no place for
it). The CA is trusted through `SSL_CERT_FILE`; without it, TLS fails with `PartialChain`.

**Generator / tooling only**

- smithy-gradle-plugin 1.5.0 does not track `"sources"` in `smithy-build.json` as a task input,
  so `smithyBuild` stayed `UP-TO-DATE` after the model changed. This is fixed in
  `model/codegen/openapi/build.gradle.kts`.
- Every Kiota run warns `A servers entry (v3) … was not present in the OpenAPI description`.
  Smithy-derived OpenAPI has no `servers`, so the base URL is set on the adapter.
- Calls are built from URL paths (`alpha.Echo.PostAsync` on `client.EchoAlpha`), not operation
  names. Model names come from smithy-openapi (`EchoRequestContent`, `BadRequestResponseContent`).
  An error's `message` member becomes `MessageEscaped`, because `ApiException.Message` exists.
