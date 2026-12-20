namespace I6Example.Tools;

/// <summary>Locates the repository folders so the tools work from any current directory.</summary>
internal static class RepoLayout
{
    /// <summary>The <c>dotnet/</c> folder (the one containing <c>I6Example.slnx</c>).</summary>
    /// <returns>Absolute path.</returns>
    /// <exception cref="DirectoryNotFoundException">Not run from inside the repository.</exception>
    public static string DotnetDirectory()
    {
        foreach (var start in new[] { Environment.CurrentDirectory, AppContext.BaseDirectory })
        {
            for (var dir = new DirectoryInfo(start); dir is not null; dir = dir.Parent)
            {
                if (File.Exists(Path.Combine(dir.FullName, "I6Example.slnx")))
                {
                    return dir.FullName;
                }
            }
        }

        throw new DirectoryNotFoundException("Run this tool from inside the repository (I6Example.slnx not found).");
    }

    /// <summary>The shared Gradle/Smithy build, <c>model/</c> at the repository root.</summary>
    /// <returns>Absolute path.</returns>
    public static string ModelDirectory() =>
        Path.GetFullPath(Path.Combine(DotnetDirectory(), "..", "model"));

    /// <summary>The committed Smithy JSON AST snapshot, <c>model/i6-api.smithy.json</c>.</summary>
    /// <returns>Absolute path.</returns>
    public static string ModelSnapshotPath() => Path.Combine(ModelDirectory(), "i6-api.smithy.json");
}
