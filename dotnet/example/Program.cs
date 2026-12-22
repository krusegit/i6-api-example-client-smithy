// Calls the echo-alpha and echo-beta APIs of the i6 platform.

using I6Example.EchoAlpha;
using I6Example.EchoBeta;
using Microsoft.Kiota.Abstractions.Authentication;
using Microsoft.Kiota.Bundle;
using Alpha = I6Example.EchoAlpha.Models;
using Beta = I6Example.EchoBeta.Models;

var baseUrl = Environment.GetEnvironmentVariable("I6_BASE_URL") ?? "https://localhost:8443";
using var adapter = new DefaultRequestAdapter(new AnonymousAuthenticationProvider()) { BaseUrl = baseUrl };
var alpha = new EchoAlphaClient(adapter).EchoAlpha;
var beta = new EchoBetaClient(adapter).EchoBeta;

// Repeat a message three times.
var reply = await alpha.Echo.PostAsync(new() { Message = "hello ", Repeat = 3 });
Console.WriteLine(reply?.Message);

// Shout it.
reply = await alpha.Echo.PostAsync(new() { Message = "hello i6", Style = Alpha.EchoStyle.Shout });
Console.WriteLine(reply?.Message);

// Run a text through a list of steps, applied in order.
var transformed = await beta.Transform.PostAsync(new()
{
    Text = "hello platform",
    Steps =
    [
        new() { Replace = new() { From = "platform", To = "i6 world" } },
        new() { Case = new() { Style = Beta.CaseStyle.Upper } },
        new() { Reverse = new() },
        new() { Truncate = new() { MaxChars = 5 } },
    ],
});
Console.WriteLine(transformed?.Result);

// Every operation has its own typed errors.
try
{
    reply = await alpha.Echo.PostAsync(new() { Message = "top secret plans" });
    Console.WriteLine(reply?.Message);
}
catch (Alpha.ForbiddenWordResponseContent e)
{
    Console.WriteLine($"\"{e.Word}\" is not allowed");
}
catch (Alpha.ValidationErrorResponseContent e)
{
    Console.WriteLine($"{e.Field}: {e.Reason}");
}
