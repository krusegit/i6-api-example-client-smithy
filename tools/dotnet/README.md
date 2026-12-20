# tools/dotnet — fetch-model and generate for `dotnet/`

Run from the repository root (any directory inside the checkout works). Needs the .NET 10 SDK and,
for `generate`, a JDK 17+ for the Gradle/Smithy build.

```sh
dotnet run --project tools/dotnet -- fetch-model [--proxy URL]
dotnet run --project tools/dotnet -- generate
```

- **fetch-model** sends `GET <proxy>/smithy.json` over HTTP/2 cleartext (prior knowledge). It
  requires HTTP 200 and a JSON object with a top-level `"smithy"` key, then writes the body
  byte-for-byte to `model/i6-api.smithy.json`. The proxy defaults to `$I6_PROXY_URL`, else
  `http://127.0.0.1:8080`.
- **generate** works in four steps:
  1. Runs `model/gradlew -q :openapi:smithyBuild` (`gradlew.bat` on Windows) with working
     directory `model/`. This runs the official smithy-openapi 1.75.1 plugin, one projection per
     service.
  2. Copies each `<Service>.openapi.json` verbatim into `openapi/` here.
  3. Runs Kiota (pinned to 1.40.0 in `.config/dotnet-tools.json`) with `--clean-output` into
     `dotnet/clients/EchoAlpha` and `dotnet/clients/EchoBeta`, then removes Kiota's `.kiota.log`.
  4. Writes `dotnet/clients/I6Example.Clients.csproj`.

  Running `generate` twice leaves no diff. Generated files are never edited.
