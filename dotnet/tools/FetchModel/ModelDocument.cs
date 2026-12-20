using System.Text.Json;

namespace I6Example.Tools;

/// <summary>Sanity checks for the Smithy JSON AST served at <c>GET /smithy.json</c>.</summary>
internal static class ModelDocument
{
    /// <summary>Checks that <paramref name="body"/> is a JSON object with a top-level <c>"smithy"</c> key.</summary>
    /// <param name="body">Response body as received.</param>
    /// <returns>Null when it looks like a Smithy JSON AST, otherwise what is wrong.</returns>
    public static string? Problem(ReadOnlyMemory<byte> body)
    {
        try
        {
            using var document = JsonDocument.Parse(body);
            if (document.RootElement.ValueKind != JsonValueKind.Object)
            {
                return $"expected a JSON object, got {document.RootElement.ValueKind}";
            }

            return document.RootElement.TryGetProperty("smithy", out _)
                ? null
                : "the JSON object has no top-level \"smithy\" key";
        }
        catch (JsonException e)
        {
            return $"not valid JSON: {e.Message}";
        }
    }
}
