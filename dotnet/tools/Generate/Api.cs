namespace I6Example.Tools;

/// <summary>One generated client: a Smithy service, projected to OpenAPI, then fed to Kiota.</summary>
/// <param name="Projection">smithy-build projection in <c>model/codegen/openapi/smithy-build.json</c>.</param>
/// <param name="Namespace">C# namespace of the generated client.</param>
/// <param name="ClientClass">Name of the generated root client class.</param>
internal sealed record Api(string Projection, string Namespace, string ClientClass)
{
    /// <summary>Folder (relative to <c>dotnet/</c>) that Kiota writes this client to.</summary>
    public string OutputFolder => $"{GeneratedRoot}/{ClientClass[..^"Client".Length]}";

    /// <summary>Root of all Kiota output, relative to <c>dotnet/</c>. Marked generated in .editorconfig.</summary>
    public const string GeneratedRoot = "src/I6Example.Client/Generated";

    /// <summary>Where the OpenAPI documents are copied, relative to <c>dotnet/</c>.</summary>
    public const string OpenApiFolder = "openapi";

    /// <summary>The clients this repository generates, one per Smithy service.</summary>
    public static readonly IReadOnlyList<Api> All =
    [
        new("echo-alpha", "I6Example.EchoAlpha", "EchoAlphaClient"),
        new("echo-beta", "I6Example.EchoBeta", "EchoBetaClient"),
    ];
}
