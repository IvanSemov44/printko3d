using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Storefront.Application.Assistant;
using Storefront.Application.Catalog;
using Storefront.IntegrationTests.Auth;
using Storefront.IntegrationTests.Persistence;

namespace Storefront.IntegrationTests.Assistant;

[Collection(PostgresCollection.Name)]
public sealed class AssistantStartupTests(PostgresFixture postgres)
{
    private static IEnumerable<Exception> Chain(Exception exception)
    {
        for (var current = exception; current is not null; current = current.InnerException)
        {
            yield return current;
        }
    }

    [Fact]
    public async Task TheAssistant_RunsTheLoopThroughTheTestModelAndATool_WithoutANetwork()
    {
        await using var host = await AuthApiHost.CreateAsync(
            postgres,
            createAdmin: false,
            configureServices: services => services.AddSingleton<IAssistantTool, EchoTool>());
        await using var scope = host.Services.CreateAsyncScope();
        var assistant = scope.ServiceProvider.GetRequiredService<IServiceManager>().Assistant;
        var request = new AssistantRequest([new ChatMessage(ChatRole.Buyer, "Find a red vase")]);

        var reply = await assistant.SendAsync(request, new AssistantCaller.Guest("cart-token-1"), CancellationToken.None);

        Assert.Equal(AssistantOutcome.Answered, reply.Outcome);
        Assert.Equal("""{"echo":"Find a red vase"}""", reply.Text);
        Assert.Equal(["cart"], reply.Changed);
        Assert.Equal(12, reply.InputTokens);
        Assert.Equal(8, reply.OutputTokens);
    }

    [Fact]
    public async Task TheApi_RefusesToStart_WithZeroMaxTurns()
    {
        var exception = await Record.ExceptionAsync(async () =>
        {
            await using var host = await AuthApiHost.CreateAsync(
                postgres,
                createAdmin: false,
                extraSettings: new Dictionary<string, string> { ["Assistant:MaxTurns"] = "0" });
        });

        Assert.NotNull(exception);
        Assert.Contains(Chain(exception), e => e is OptionsValidationException);
    }

    /// <summary>Gives back the text it got, and says it changed the cart, so the whole reply can be checked.</summary>
    private sealed class EchoTool : IAssistantTool
    {
        public string Name => "echo";

        public string Description => "Repeats the text.";

        public JsonElement InputSchema { get; } = JsonSerializer.SerializeToElement(new { type = "object" });

        public string? Changes => "cart";

        public bool IsAvailableTo(AssistantCaller caller) => true;

        public Task<object> ExecuteAsync(JsonElement input, AssistantCaller caller, CancellationToken cancellationToken) =>
            Task.FromResult<object>(new { Echo = input.GetProperty("text").GetString() });
    }
}
