using System.Globalization;
using System.Text;

namespace I6Example.Cli;

/// <summary>Prints one PASS/FAIL line per check and counts the failures.</summary>
/// <param name="output">Where the lines go.</param>
internal sealed class Checks(TextWriter output)
{
    /// <summary>Number of checks so far.</summary>
    public int Total { get; private set; }

    /// <summary>Number of failed checks so far.</summary>
    public int Failures { get; private set; }

    /// <summary><c>All N checks passed.</c> or <c>K of N checks FAILED</c>.</summary>
    public string Summary => Failures == 0
        ? string.Create(CultureInfo.InvariantCulture, $"All {Total} checks passed.")
        : string.Create(CultureInfo.InvariantCulture, $"{Failures} of {Total} checks FAILED");

    /// <summary>Checks that <paramref name="actual"/> equals <paramref name="expected"/>.</summary>
    /// <typeparam name="T">Value type.</typeparam>
    /// <param name="what">Check name.</param>
    /// <param name="expected">Expected value.</param>
    /// <param name="actual">Value from the platform.</param>
    public void Equal<T>(string what, T expected, T actual)
    {
        var ok = EqualityComparer<T>.Default.Equals(expected, actual);
        True(what, ok, ok ? Show(actual) : $"expected {Show(expected)}, got {Show(actual)}");
    }

    /// <summary>Records a check with an arbitrary outcome.</summary>
    /// <param name="what">Check name.</param>
    /// <param name="ok">Whether it passed.</param>
    /// <param name="detail">What was observed.</param>
    public void True(string what, bool ok, string detail)
    {
        Total++;
        Failures += ok ? 0 : 1;
        output.WriteLine($"{(ok ? "PASS" : "FAIL")} {what}: {detail}");
    }

    private static string Show<T>(T value) => value switch
    {
        null => "null",
        string s => $"\"{s}\"",
        IEnumerable<string> items => $"[{string.Join(", ", items.Select(Show))}]",
        IFormattable f => f.ToString(null, CultureInfo.InvariantCulture),
        _ => value.ToString() ?? string.Empty,
    };
}

/// <summary>
/// What the echo APIs should return, computed locally from the request. "Characters" are Unicode
/// scalar values (<see cref="Rune"/>s), not UTF-16 code units or grapheme clusters.
/// </summary>
internal static class Expected
{
    /// <summary>The message concatenated <paramref name="repeat"/> times.</summary>
    /// <param name="message">Message.</param>
    /// <param name="repeat">Copies; not negative.</param>
    /// <returns>The repeated text.</returns>
    public static string Repeated(string message, int repeat)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(repeat);
        return string.Concat(Enumerable.Repeat(message, repeat));
    }

    /// <summary>Reverses by Unicode scalar value, then optionally upper-cases (<see cref="ToUpperFull"/>).</summary>
    /// <param name="text">Input text.</param>
    /// <param name="uppercase">Whether to upper-case.</param>
    /// <returns>The expected text.</returns>
    public static string Reversed(string text, bool uppercase)
    {
        ArgumentNullException.ThrowIfNull(text);
        var reversed = string.Concat(text.EnumerateRunes().Reverse().Select(r => r.ToString()));
        return uppercase ? ToUpperFull(reversed) : reversed;
    }

    /// <summary>
    /// Upper-cases with Unicode full case mapping for the characters this example sends. .NET only
    /// implements simple (1:1) mapping, so <c>"ß".ToUpperInvariant()</c> stays <c>"ß"</c>; Unicode's
    /// SpecialCasing.txt (used by Rust, Python and JavaScript) maps it to <c>"SS"</c>. This adds that
    /// one length-changing mapping on top of <see cref="Rune.ToUpperInvariant"/>.
    /// </summary>
    /// <param name="text">Text.</param>
    /// <returns>Upper-cased text.</returns>
    public static string ToUpperFull(string text)
    {
        ArgumentNullException.ThrowIfNull(text);
        return string.Concat(text.EnumerateRunes().Select(r => r.Value == 0x00DF ? "SS" : Rune.ToUpperInvariant(r).ToString()));
    }

    /// <summary>Number of Unicode scalar values.</summary>
    /// <param name="text">Text.</param>
    /// <returns>The count.</returns>
    public static long ScalarCount(string text)
    {
        ArgumentNullException.ThrowIfNull(text);
        return text.EnumerateRunes().Count();
    }

    /// <summary>
    /// Error shape name from a restJson1 <c>x-amzn-errortype</c> value: drops a <c>namespace#</c>
    /// prefix and a <c>:extra</c> suffix, as the protocol specifies.
    /// </summary>
    /// <param name="header">Header value, e.g. <c>i6#BadRequest</c>.</param>
    /// <returns>Shape name, or null when missing.</returns>
    public static string? ErrorShapeName(string? header)
    {
        var name = header?.Split(':')[0].Trim();
        name = name?[(name.LastIndexOf('#') + 1)..];
        return string.IsNullOrEmpty(name) ? null : name;
    }
}
