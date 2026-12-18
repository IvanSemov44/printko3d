using System.Text.Json;
using Storefront.Application.Assistant;

namespace Storefront.UnitTests;

public class AssistantLoopTests
{
    private static readonly AssistantCaller Guest = new AssistantCaller.Guest("cart-token-1");
    private static readonly AssistantRequest Question = new([new ChatMessage(ChatRole.Buyer, "Do you have a red vase?")]);

    [Fact]
    public async Task Send_WhenTheModelAnswersAtOnce_ReturnsItsTextAndRunsNoTool()
    {
        var tool = new RecordingTool("search_products");
        var model = new ScriptedChatModel(Text("We have three red vases."));
        var service = CreateService(model, tool);

        var reply = await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal(AssistantOutcome.Answered, reply.Outcome);
        Assert.Equal("We have three red vases.", reply.Text);
        Assert.Empty(tool.Calls);
        Assert.Single(model.Requests);
    }

    [Fact]
    public async Task Send_WhenTheModelAsksForATool_GivesItTheResultAndReturnsTheNextText()
    {
        var tool = new RecordingTool("search_products", result: new { Count = 3 });
        var model = new ScriptedChatModel(Calls(Call("call-1", "search_products")), Text("We have three."));
        var service = CreateService(model, tool);

        var reply = await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal("We have three.", reply.Text);
        var turn = Assert.Single(model.Requests[1].ToolTurns);
        var result = Assert.Single(turn.Results);
        Assert.Equal("call-1", result.CallId);
        Assert.Equal("""{"count":3}""", result.Content);
    }

    [Fact]
    public async Task Send_WhenTheModelAsksForTwoToolsAtOnce_RunsBothInOrderWithinOneTurn()
    {
        var search = new RecordingTool("search_products", result: "found");
        var stock = new RecordingTool("check_stock", result: "in stock");
        var model = new ScriptedChatModel(Calls(Call("call-1", "search_products"), Call("call-2", "check_stock")), Text("Yes."));
        var service = CreateService(model, search, stock);

        await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal(2, model.Requests.Count);
        var turn = Assert.Single(model.Requests[1].ToolTurns);
        Assert.Equal(["call-1", "call-2"], turn.Results.Select(result => result.CallId));
        Assert.Equal(["\"found\"", "\"in stock\""], turn.Results.Select(result => result.Content));
    }

    [Fact]
    public async Task Send_WhenTheModelKeepsAskingForTools_StopsAfterMaxTurnsWithoutText()
    {
        var tool = new RecordingTool("search_products");
        var model = new ScriptedChatModel(
            Calls(Call("call-1", "search_products")),
            Calls(Call("call-2", "search_products")),
            Calls(Call("call-3", "search_products")),
            Text("Never reached."));
        var service = CreateService(model, maxTurns: 3, tool);

        var reply = await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal(AssistantOutcome.TurnLimitReached, reply.Outcome);
        Assert.Null(reply.Text);
        Assert.Equal(3, model.Requests.Count);
    }

    [Fact]
    public async Task Send_OffersTheModelOnlyTheToolsTheCallerMayUse()
    {
        var search = new RecordingTool("search_products");
        var orders = new RecordingTool("list_orders", availableTo: caller => caller is AssistantCaller.Admin);
        var model = new ScriptedChatModel(Text("Hello."));
        var service = CreateService(model, search, orders);

        await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal(["search_products"], model.Requests[0].Tools.Select(tool => tool.Name));
    }

    [Theory]
    [InlineData("list_orders")]
    [InlineData("drop_database")]
    public async Task Send_WhenTheModelAsksForAToolTheCallerMayNotUse_RunsNothingAndReportsItAsUnknown(string name)
    {
        var orders = new RecordingTool("list_orders", availableTo: caller => caller is AssistantCaller.Admin);
        var model = new ScriptedChatModel(Calls(Call("call-1", name)), Text("I cannot do that."));
        var service = CreateService(model, orders);

        var reply = await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Empty(orders.Calls);
        Assert.Equal("""{"error":"unknown_tool"}""", model.Requests[1].ToolTurns[0].Results[0].Content);
        Assert.Equal(AssistantOutcome.Answered, reply.Outcome);
    }

    [Fact]
    public async Task Send_WhenAToolFails_TellsTheModelOnlyThatItFailedAndGoesOn()
    {
        var tool = new RecordingTool("search_products", failure: new InvalidOperationException("Host=db;Password=secret"));
        var model = new ScriptedChatModel(Calls(Call("call-1", "search_products")), Text("Please try again."));
        var service = CreateService(model, tool);

        var reply = await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal("""{"error":"tool_failed"}""", model.Requests[1].ToolTurns[0].Results[0].Content);
        Assert.Equal("Please try again.", reply.Text);
    }

    [Fact]
    public async Task Send_GivesTheToolTheCallerAndTheInputUnchanged()
    {
        var caller = new AssistantCaller.Customer(Guid.Parse("8d3f1a52-6c0e-4b8a-9f3e-2a7c5b1d9e40"));
        var tool = new RecordingTool("search_products");
        var call = Call("call-1", "search_products");
        var model = new ScriptedChatModel(Calls(call), Text("Done."));
        var service = CreateService(model, tool);

        await service.SendAsync(Question, caller, CancellationToken.None);

        var recorded = Assert.Single(tool.Calls);
        Assert.Same(caller, recorded.Caller);
        Assert.Equal(call.Input.GetRawText(), recorded.Input.GetRawText());
    }

    [Fact]
    public async Task Send_ReturnsTheSumOfTheTokensOfAllCalls()
    {
        var tool = new RecordingTool("search_products");
        var model = new ScriptedChatModel(
            Calls(Call("call-1", "search_products")) with { InputTokens = 120, OutputTokens = 15 },
            Text("Done.") with { InputTokens = 200, OutputTokens = 40 });
        var service = CreateService(model, tool);

        var reply = await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal(320, reply.InputTokens);
        Assert.Equal(55, reply.OutputTokens);
    }

    [Fact]
    public async Task Send_WhenToolsChangeTheCart_ListsTheCartOnceAndNotTheToolsThatOnlyRead()
    {
        var search = new RecordingTool("search_products");
        var add = new RecordingTool("add_to_cart", changes: "cart");
        var model = new ScriptedChatModel(
            Calls(Call("call-1", "search_products"), Call("call-2", "add_to_cart"), Call("call-3", "add_to_cart")),
            Text("Added."));
        var service = CreateService(model, search, add);

        var reply = await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal(["cart"], reply.Changed);
    }

    [Fact]
    public async Task Send_PassesTheCallersTokenToTheModel()
    {
        using var source = new CancellationTokenSource();
        var model = new ScriptedChatModel(Text("Hello."));
        var service = CreateService(model);

        await service.SendAsync(Question, Guest, source.Token);

        Assert.Equal(source.Token, Assert.Single(model.Tokens));
    }

    [Fact]
    public async Task Send_WhenTheCallerCancelsWhileAToolRuns_StopsInsteadOfReportingAFailure()
    {
        using var source = new CancellationTokenSource();
        var tool = new RecordingTool(
            "search_products",
            failure: new OperationCanceledException(source.Token),
            onRun: source.Cancel);
        var model = new ScriptedChatModel(Calls(Call("call-1", "search_products")), Text("Never reached."));
        var service = CreateService(model, tool);

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.SendAsync(Question, Guest, source.Token));
        Assert.Single(model.Requests);
    }

    [Fact]
    public async Task Send_WhenAToolTimesOutWhileTheCallerWaits_TellsTheModelItFailed()
    {
        var tool = new RecordingTool("search_products", failure: new TaskCanceledException("The request timed out."));
        var model = new ScriptedChatModel(Calls(Call("call-1", "search_products")), Text("Please try again."));
        var service = CreateService(model, tool);

        var reply = await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal("""{"error":"tool_failed"}""", model.Requests[1].ToolTurns[0].Results[0].Content);
        Assert.Equal("Please try again.", reply.Text);
    }

    [Fact]
    public async Task Send_WhenAToolResultCannotBeSerialized_TellsTheModelItFailed()
    {
        var tool = new RecordingTool("search_products", result: typeof(string));
        var model = new ScriptedChatModel(Calls(Call("call-1", "search_products")), Text("Please try again."));
        var service = CreateService(model, tool);

        var reply = await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal("""{"error":"tool_failed"}""", model.Requests[1].ToolTurns[0].Results[0].Content);
        Assert.Equal("Please try again.", reply.Text);
    }

    [Fact]
    public async Task Send_WhenAToolThatChangesTheCartFails_StillListsTheCart()
    {
        var add = new RecordingTool("add_to_cart", changes: "cart", failure: new InvalidOperationException("Failed after saving."));
        var model = new ScriptedChatModel(Calls(Call("call-1", "add_to_cart")), Text("Please try again."));
        var service = CreateService(model, add);

        var reply = await service.SendAsync(Question, Guest, CancellationToken.None);

        Assert.Equal(["cart"], reply.Changed);
    }

    [Fact]
    public void Create_WithTwoToolsOfTheSameName_FailsAndNamesTheTool()
    {
        var model = new ScriptedChatModel(Text("Never sent."));

        var exception = Assert.Throws<InvalidOperationException>(
            () => CreateService(model, new RecordingTool("search_products"), new RecordingTool("search_products")));

        Assert.Contains("search_products", exception.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Send_WithAHistoryExactlyAtTheLimit_GivesTheModelAllOfIt()
    {
        var request = Conversation(400, 300, 300);
        var model = new ScriptedChatModel(Text("Hello."));
        var service = CreateServiceWithHistoryLimit(model, 1000);

        await service.SendAsync(request, Guest, CancellationToken.None);

        Assert.Equal(request.Messages, model.Requests[0].History);
    }

    [Fact]
    public async Task Send_WithAHistoryOverTheLimit_LeavesOutTheOldestMessagesWholeOnEveryTurn()
    {
        var request = Conversation(500, 300, 200, 400);
        var tool = new RecordingTool("search_products");
        var model = new ScriptedChatModel(Calls(Call("call-1", "search_products")), Text("Hello."));
        var service = CreateServiceWithHistoryLimit(model, 1000, tool);

        await service.SendAsync(request, Guest, CancellationToken.None);

        Assert.All(model.Requests, sent => Assert.Equal(request.Messages.Skip(1), sent.History));
    }

    [Fact]
    public async Task Send_WithAHistoryOverTheLimit_StopsAtTheFirstMessageThatDoesNotFit()
    {
        var request = Conversation(100, 600, 200, 300, 400);
        var model = new ScriptedChatModel(Text("Hello."));
        var service = CreateServiceWithHistoryLimit(model, 1000);

        await service.SendAsync(request, Guest, CancellationToken.None);

        Assert.Equal(request.Messages.Skip(2), model.Requests[0].History);
    }

    [Fact]
    public async Task Send_WhenTheTrimmedHistoryWouldStartWithTheAssistant_LeavesThatMessageOutToo()
    {
        var request = Conversation(900, 200, 100, 200, 400);
        var model = new ScriptedChatModel(Text("Hello."));
        var service = CreateServiceWithHistoryLimit(model, 1000);

        await service.SendAsync(request, Guest, CancellationToken.None);

        Assert.Equal(request.Messages.Skip(2), model.Requests[0].History);
        Assert.Equal(ChatRole.Buyer, model.Requests[0].History[0].Role);
    }

    [Fact]
    public async Task Send_WhenTheWholeHistoryStartsWithTheAssistant_GivesTheModelTheBuyersMessagesFirst()
    {
        var request = Conversation(100, 200, 300);
        request = new AssistantRequest([new ChatMessage(ChatRole.Assistant, "Hi, how can I help?"), .. request.Messages]);
        var model = new ScriptedChatModel(Text("Hello."));
        var service = CreateServiceWithHistoryLimit(model, 1000);

        await service.SendAsync(request, Guest, CancellationToken.None);

        Assert.Equal(request.Messages.Skip(1), model.Requests[0].History);
    }

    [Fact]
    public async Task Send_WhenOnlyTheLastMessageFits_KeepsItWhole()
    {
        var request = Conversation(300, 900);
        var model = new ScriptedChatModel(Text("Hello."));
        var service = CreateServiceWithHistoryLimit(model, 1000);

        await service.SendAsync(request, Guest, CancellationToken.None);

        Assert.Equal([request.Messages[^1]], model.Requests[0].History);
    }

    [Fact]
    public void Options_ByDefault_AreValidAndTurnTheAssistantOff()
    {
        var options = new AssistantOptions();

        Assert.True(AssistantOptions.IsValid(options));
        Assert.False(options.Enabled);
    }

    [Theory]
    [InlineData(0, 1000, 8000, 20, 60, 300)]
    [InlineData(21, 1000, 8000, 20, 60, 300)]
    [InlineData(5, 0, 8000, 20, 60, 300)]
    [InlineData(5, 4001, 8000, 20, 60, 300)]
    [InlineData(5, 1000, 999, 20, 60, 300)]
    [InlineData(5, 1000, 50_001, 20, 60, 300)]
    [InlineData(5, 2000, 1500, 20, 60, 300)]
    [InlineData(5, 1000, 8000, 0, 60, 300)]
    [InlineData(5, 1000, 8000, 1001, 60, 300)]
    [InlineData(5, 1000, 8000, 20, 0, 300)]
    [InlineData(5, 1000, 8000, 20, 1001, 300)]
    [InlineData(5, 1000, 8000, 20, 60, 0)]
    [InlineData(5, 1000, 8000, 20, 60, 1001)]
    public void Options_OutsideTheirBounds_AreInvalid(
        int maxTurns, int maxMessageLength, int maxHistoryLength, int guestPerHour, int customerPerHour, int newGuestPerHour)
    {
        var options = new AssistantOptions
        {
            MaxTurns = maxTurns,
            MaxMessageLength = maxMessageLength,
            MaxHistoryLength = maxHistoryLength,
            GuestMessagesPerHour = guestPerHour,
            CustomerMessagesPerHour = customerPerHour,
            NewGuestMessagesPerHour = newGuestPerHour,
        };

        Assert.False(AssistantOptions.IsValid(options));
    }

    [Fact]
    public void Guest_WhenWrittenAsText_HidesTheCartToken()
    {
        var text = new AssistantCaller.Guest("secret-cart-token").ToString();

        Assert.DoesNotContain("secret-cart-token", text, StringComparison.Ordinal);
    }

    private static AssistantService CreateService(IChatModel model, params IAssistantTool[] tools) =>
        CreateService(model, maxTurns: 5, tools);

    private static AssistantService CreateService(IChatModel model, int maxTurns, params IAssistantTool[] tools) =>
        new(model, tools, new AssistantOptions { MaxTurns = maxTurns });

    private static AssistantService CreateServiceWithHistoryLimit(IChatModel model, int maxHistoryLength, params IAssistantTool[] tools) =>
        new(model, tools, new AssistantOptions { MaxHistoryLength = maxHistoryLength });

    /// <summary>Messages of the given lengths, oldest first, taking turns and ending with the buyer's.</summary>
    private static AssistantRequest Conversation(params int[] lengths) =>
        new([.. lengths.Select((length, index) => new ChatMessage(
            (lengths.Length - 1 - index) % 2 == 0 ? ChatRole.Buyer : ChatRole.Assistant,
            new string((char)('a' + index), length)))]);

    private static ChatModelReply Text(string text) => new(text, [], 0, 0);

    private static ChatModelReply Calls(params ToolCall[] calls) => new(null, calls, 0, 0);

    private static ToolCall Call(string id, string name) =>
        new(id, name, JsonSerializer.SerializeToElement(new { query = "red vase" }));

    /// <summary>Answers with the given replies in order, like a model would, and keeps every request and token it got.</summary>
    private sealed class ScriptedChatModel(params ChatModelReply[] replies) : IChatModel
    {
        private readonly Queue<ChatModelReply> _replies = new(replies);

        public List<ChatModelRequest> Requests { get; } = [];

        public List<CancellationToken> Tokens { get; } = [];

        public Task<ChatModelReply> CompleteAsync(ChatModelRequest request, CancellationToken cancellationToken)
        {
            cancellationToken.ThrowIfCancellationRequested();
            Requests.Add(request);
            Tokens.Add(cancellationToken);
            return _replies.TryDequeue(out var reply)
                ? Task.FromResult(reply)
                : throw new InvalidOperationException("The script has no more replies.");
        }
    }

    private sealed record ToolRun(JsonElement Input, AssistantCaller Caller);

    private sealed class RecordingTool(
        string name,
        string? changes = null,
        Func<AssistantCaller, bool>? availableTo = null,
        object? result = null,
        Exception? failure = null,
        Action? onRun = null) : IAssistantTool
    {
        public List<ToolRun> Calls { get; } = [];

        public string Name => name;

        public string Description => $"The test tool {name}.";

        public JsonElement InputSchema { get; } = JsonSerializer.SerializeToElement(new { type = "object" });

        public string? Changes => changes;

        public bool IsAvailableTo(AssistantCaller caller) => availableTo?.Invoke(caller) ?? true;

        public Task<object> ExecuteAsync(JsonElement input, AssistantCaller caller, CancellationToken cancellationToken)
        {
            Calls.Add(new ToolRun(input, caller));
            onRun?.Invoke();
            return failure is null ? Task.FromResult(result ?? new { Ok = true }) : Task.FromException<object>(failure);
        }
    }
}
