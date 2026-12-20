# tools/dotnet — fetch-model and generate for `dotnet/`

Run from the repository root (any directory inside the checkout works). Needs the .NET 10 SDK and,
for `generate`, a JDK 17+ for the Gradle/Smithy build.

```sh
dotnet run --project tools/dotnet -- fetch-model [BASE_URL]
dotnet run --project tools/dotnet -- generate
```

- **fetch-model** sends `GET <base>/smithy.json` with a default `HttpClient` (HTTPS or plain
  HTTP, no special transport settings). It requires HTTP 200 and a JSON object with a top-level
  `"smithy"` key, then writes the body byte-for-byte to `model/i6-api.smithy.json`. The base URL
  is the argument, else `$I6_BASE_URL`, else `https://localhost:8443`. A private CA is trusted
  through `SSL_CERT_FILE` (.NET on Linux reads it), e.g.
  `SSL_CERT_FILE=/tmp/i6-live-tls/ca.pem dotnet run --project tools/dotnet -- fetch-model https://localhost:38445`.
  Against the live platform it writes the same bytes as the committed snapshot.
- **generate** works in four steps:
  1. Runs `model/gradlew -q :openapi:smithyBuild` (`gradlew.bat` on Windows) with working
     directory `model/`. This runs the official smithy-openapi 1.75.1 plugin, one projection per
     service, with `useIntegerType` and `unionStrategy: structure`
     (`model/codegen/openapi/smithy-build.json`; why: [`dotnet/README.md`](../../dotnet/README.md#regenerate--fetch-the-model)).
  2. Copies each `<Service>.openapi.json` verbatim into `openapi/` here.
  3. Runs Kiota (pinned to 1.40.0 in `.config/dotnet-tools.json`) with `--clean-output` into
     `dotnet/clients/EchoAlpha` and `dotnet/clients/EchoBeta`, then removes Kiota's `.kiota.log`.
     The only warnings left are the two about the missing `servers` entry.
  4. Writes `dotnet/clients/I6Example.Clients.csproj`.

  Running `generate` twice leaves no diff. Generated files are never edited.

The tool builds with `TreatWarningsAsErrors`.
