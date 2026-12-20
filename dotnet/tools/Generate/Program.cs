using System.Diagnostics;
using I6Example.Tools;

// generate: Smithy model -> OpenAPI (official smithy-openapi plugin, via the shared Gradle build)
// -> C# clients (Microsoft Kiota, pinned in .config/dotnet-tools.json).
//   1. model/gradlew -q :openapi:smithyBuild   (gradlew.bat on Windows; cwd = model/)
//   2. copy each projection's *.openapi.json verbatim into dotnet/openapi/
//   3. kiota generate --clean-output, one client per Smithy service
// Output folders are emptied first, so running this twice leaves no diff.
// Usage: dotnet run --project tools/Generate
if (args.Length > 0)
{
    await Console.Error.WriteLineAsync("usage: dotnet run --project tools/Generate   (no arguments)");
    return 2;
}

var dotnetDir = RepoLayout.DotnetDirectory();
var modelDir = RepoLayout.ModelDirectory();
var gradlew = Path.Combine(modelDir, OperatingSystem.IsWindows() ? "gradlew.bat" : "gradlew");

if (await RunAsync(gradlew, modelDir, "-q", ":openapi:smithyBuild") is var gradleExit and not 0)
{
    return gradleExit;
}

var openApiDir = Path.Combine(dotnetDir, Api.OpenApiFolder);
ResetDirectory(openApiDir);
var documents = new Dictionary<Api, string>();
foreach (var api in Api.All)
{
    var pluginOutput = Path.Combine(
        modelDir, "codegen", "openapi", "build", "smithyprojections", "openapi", api.Projection, "openapi");
    var found = Directory.Exists(pluginOutput) ? Directory.GetFiles(pluginOutput, "*.openapi.json") : [];
    if (found.Length != 1)
    {
        await Console.Error.WriteLineAsync(
            $"generate: expected exactly one *.openapi.json in {pluginOutput}, found {found.Length}");
        return 1;
    }

    var target = Path.Combine(openApiDir, Path.GetFileName(found[0]));
    File.Copy(found[0], target);
    documents[api] = Path.GetRelativePath(dotnetDir, target).Replace('\\', '/');
    Console.WriteLine($"generate: {api.Projection} -> {documents[api]}");
}

ResetDirectory(Path.Combine(dotnetDir, Api.GeneratedRoot));
if (await RunAsync("dotnet", dotnetDir, "tool", "restore") is var restoreExit and not 0)
{
    return restoreExit;
}

foreach (var api in Api.All)
{
    var exit = await RunAsync(
        "dotnet", dotnetDir,
        "tool", "run", "kiota", "generate",
        "--language", "CSharp",
        "--openapi", documents[api],
        "--output", api.OutputFolder,
        "--class-name", api.ClientClass,
        "--namespace-name", api.Namespace,
        "--exclude-backward-compatible",
        "--clean-output",
        "--log-level", "Warning");
    if (exit != 0)
    {
        return exit;
    }

    // Kiota also writes its console log into the output folder; it is not part of the client.
    File.Delete(Path.Combine(dotnetDir, api.OutputFolder, ".kiota.log"));
}

Console.WriteLine($"generate: wrote {Api.GeneratedRoot}");
return 0;

static void ResetDirectory(string path)
{
    if (Directory.Exists(path))
    {
        Directory.Delete(path, recursive: true);
    }

    _ = Directory.CreateDirectory(path);
}

static async Task<int> RunAsync(string fileName, string workingDirectory, params string[] arguments)
{
    var start = new ProcessStartInfo(fileName) { WorkingDirectory = workingDirectory };
    foreach (var argument in arguments)
    {
        start.ArgumentList.Add(argument);
    }

    // Keep Kiota local and quiet: no update check, no hints, no telemetry.
    start.Environment["KIOTA_UPDATE__DISABLED"] = "true";
    start.Environment["KIOTA_TUTORIAL_ENABLED"] = "false";
    start.Environment["KIOTA_CLI_TELEMETRY_OPTOUT"] = "true";
    Console.WriteLine($"> {Path.GetFileName(fileName)} {string.Join(' ', arguments)}");
    using var process = Process.Start(start) ?? throw new InvalidOperationException($"could not start {fileName}");
    await process.WaitForExitAsync();
    if (process.ExitCode != 0)
    {
        await Console.Error.WriteLineAsync($"generate: '{Path.GetFileName(fileName)}' failed with exit code {process.ExitCode}");
    }

    return process.ExitCode;
}
