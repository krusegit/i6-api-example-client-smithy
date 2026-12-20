using I6Example.Cli;

namespace I6Example.Tests;

public sealed class CliOptionsTests
{
    [Fact]
    public void DefaultsToLocalProxy() =>
        Assert.Equal(new Uri("http://127.0.0.1:8080"), CliOptions.Parse([], null).ProxyUrl);

    [Fact]
    public void EnvironmentOverridesDefault() =>
        Assert.Equal(new Uri("http://10.0.0.1:9000"), CliOptions.Parse([], "http://10.0.0.1:9000").ProxyUrl);

    [Fact]
    public void BlankEnvironmentIsIgnored() =>
        Assert.Equal(new Uri(CliOptions.DefaultProxyUrl), CliOptions.Parse([], "  ").ProxyUrl);

    [Theory]
    [InlineData("--proxy", "http://127.0.0.1:28080")]
    [InlineData("--proxy=http://127.0.0.1:28080", null)]
    public void FlagOverridesEnvironment(string first, string? second)
    {
        string[] args = second is null ? [first] : [first, second];
        Assert.Equal(new Uri("http://127.0.0.1:28080"), CliOptions.Parse(args, "http://10.0.0.1:9000").ProxyUrl);
    }

    [Theory]
    [InlineData("--proxy")]
    [InlineData("--nope")]
    [InlineData("--proxy=https://example.com")]
    [InlineData("--proxy=not a url")]
    public void RejectsBadArguments(string arg) =>
        Assert.Throws<ArgumentException>(() => CliOptions.Parse([arg], null));

    [Theory]
    [InlineData("-h")]
    [InlineData("--help")]
    public void HelpFlagIsRecognised(string arg) => Assert.True(CliOptions.Parse([arg], null).ShowHelp);
}
