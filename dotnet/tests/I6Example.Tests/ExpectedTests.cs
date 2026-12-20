using I6Example.Cli;

namespace I6Example.Tests;

public sealed class ExpectedTests
{
    [Fact]
    public void RepeatsMessage()
    {
        Assert.Equal("abab", Expected.Repeated("ab", 2));
        Assert.Equal(string.Empty, Expected.Repeated("ab", 0));
        _ = Assert.Throws<ArgumentOutOfRangeException>(() => Expected.Repeated("ab", -1));
    }

    [Fact]
    public void ReversesByScalarValueThenUppercasesWithFullMapping()
    {
        // "Grüße, i6 ✓": ß becomes "SS", so the expectation is one character longer than the input.
        Assert.Equal("\u2713 6I ,ESS\u00DCRG", Expected.Reversed("Gr\u00FC\u00DFe, i6 \u2713", uppercase: true));
        Assert.Equal("\u2713 6i ,e\u00DF\u00FCrG", Expected.Reversed("Gr\u00FC\u00DFe, i6 \u2713", uppercase: false));
    }

    [Fact]
    public void ReverseKeepsSurrogatePairsTogether() =>
        Assert.Equal("\U0001F44B a", Expected.Reversed("a \U0001F44B", uppercase: false));

    [Fact]
    public void DotnetOnlyHasSimpleCaseMapping()
    {
        // Documents why ToUpperFull exists: the BCL keeps ß as is.
        Assert.Equal("\u00DF", "\u00DF".ToUpperInvariant());
        Assert.Equal("STRASSE", Expected.ToUpperFull("stra\u00DFe"));
    }

    [Theory]
    [InlineData("Gr\u00FC\u00DFe, i6 \u2713", 11)]
    [InlineData("a \U0001F44B", 3)]
    [InlineData("e\u0301", 2)]
    [InlineData("", 0)]
    public void CountsScalarValues(string text, long expected) => Assert.Equal(expected, Expected.ScalarCount(text));

    [Theory]
    [InlineData("BadRequest", "BadRequest")]
    [InlineData("i6.echo_alpha#BadRequest", "BadRequest")]
    [InlineData("i6.echo_alpha#BadRequest:http://internal.example/", "BadRequest")]
    [InlineData(" BadRequest ", "BadRequest")]
    [InlineData("i6#", null)]
    [InlineData("", null)]
    [InlineData(null, null)]
    public void ParsesErrorTypeHeader(string? header, string? expected) =>
        Assert.Equal(expected, Expected.ErrorShapeName(header));
}
