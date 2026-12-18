using System.Text.Json;
using Storefront.Application.Assistant;
using Storefront.Infrastructure.Assistant;

namespace Storefront.IntegrationTests.Assistant;

public sealed class TestChatModelTests
{
    private static readonly ChatMessage[] History =
    [
        new(ChatRole.Buyer, "Hello"),
        new(ChatRole.Assistant, "How can I help?"),
        new(ChatRole.Buyer, "Find a red vase"),
    ];

    private static readonly ToolDescription Search = new("search_products", "Finds products.", JsonSerializer.SerializeToElement(new { type = "object" }));
    private static readonly ToolDescription Stock = new("check_stock", "Checks stock.", JsonSerializer.SerializeToElement(new { type = "object" }));

    [Fact]
    public async Task Complete_WithToolsAndNoResultYet_AsksForTheFirstToolWithTheLastBuyerText()
    {
        var model = new TestChatModel();

        var reply = await model.CompleteAsync(new ChatModelRequest(History, [Search, Stock], []), CancellationToken.None);

        Assert.Null(reply.Text);
        var call = Assert.Single(reply.ToolCalls);
        Assert.Equal("search_products", call.Name);
        Assert.Equal("""{"text":"Find a red vase"}""", call.Input.GetRawText());
    }

    [Fact]
    public async Task Complete_AfterAToolResult_AnswersWithTheResult()
    {
        var model = new TestChatModel();
        var call = new ToolCall(TestChatModel.CallId, "search_products", JsonSerializer.SerializeToElement(new { text = "Find a red vase" }));
        var turn = new ToolTurn([call], [new ToolResult(TestChatModel.CallId, """{"count":3}""")]);

        var reply = await model.CompleteAsync(new ChatModelRequest(History, [Search], [turn]), CancellationToken.None);

        Assert.Empty(reply.ToolCalls);
        Assert.Equal("""{"count":3}""", reply.Text);
    }

    [Fact]
    public async Task Complete_WithoutTools_RepeatsTheLastBuyerText()
    {
        var model = new TestChatModel();

        var reply = await model.CompleteAsync(new ChatModelRequest(History, [], []), CancellationToken.None);

        Assert.Empty(reply.ToolCalls);
        Assert.Equal("Find a red vase", reply.Text);
    }

    [Fact]
    public async Task Complete_CountsTheWordsInAndOutAsTokens()
    {
        var model = new TestChatModel();

        var reply = await model.CompleteAsync(new ChatModelRequest(History, [], []), CancellationToken.None);

        Assert.Equal(9, reply.InputTokens);
        Assert.Equal(4, reply.OutputTokens);
    }
}
