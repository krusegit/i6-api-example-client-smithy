using System.Text;
using I6Example.Tools;

namespace I6Example.Tests;

public sealed class ModelDocumentTests
{
    [Theory]
    [InlineData("""{"smithy":"2.0","shapes":{}}""")]
    [InlineData("""{"shapes":{},"smithy":"2.0"}""")]
    public void AcceptsSmithyAst(string json) => Assert.Null(ModelDocument.Problem(Encoding.UTF8.GetBytes(json)));

    [Theory]
    [InlineData("""{"openapi":"3.0.2"}""", "no top-level")]
    [InlineData("""[{"smithy":"2.0"}]""", "expected a JSON object")]
    [InlineData("""<html>""", "not valid JSON")]
    [InlineData("", "not valid JSON")]
    public void RejectsOtherBodies(string body, string expected) =>
        Assert.Contains(expected, ModelDocument.Problem(Encoding.UTF8.GetBytes(body)), StringComparison.Ordinal);
}
