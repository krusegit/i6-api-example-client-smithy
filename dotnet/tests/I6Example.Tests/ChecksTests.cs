using I6Example.Cli;

namespace I6Example.Tests;

public sealed class ChecksTests
{
    [Fact]
    public void CountsAndPrintsPassingChecks()
    {
        using var output = new StringWriter();
        var check = new Checks(output);
        check.Equal("echo.repeated", 3L, (long?)3);
        check.True("reverse.tags", ok: true, "a, b");
        Assert.Equal(0, check.Failures);
        Assert.Equal("All 2 checks passed.", check.Summary);
        Assert.Equal("PASS echo.repeated: 3\nPASS reverse.tags: a, b\n", output.ToString().ReplaceLineEndings("\n"));
    }

    [Fact]
    public void ReportsFailuresWithExpectedAndActual()
    {
        using var output = new StringWriter();
        var check = new Checks(output);
        check.Equal("echo.message", "abab", "ab");
        check.Equal<string?>("info.name", "echo-alpha", null);
        check.Equal("ok", 1, 1);
        Assert.Equal(2, check.Failures);
        Assert.Equal("2 of 3 checks FAILED", check.Summary);
        Assert.Contains("FAIL echo.message: expected \"abab\", got \"ab\"", output.ToString(), StringComparison.Ordinal);
        Assert.Contains("FAIL info.name: expected \"echo-alpha\", got null", output.ToString(), StringComparison.Ordinal);
    }
}
