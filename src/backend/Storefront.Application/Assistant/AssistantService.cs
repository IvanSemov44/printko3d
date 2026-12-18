using System.Text.Json;

namespace Storefront.Application.Assistant;

internal sealed class AssistantService : IAssistantService
{
    // The model learns only that something went wrong, never the details: they may hold internal names or data.
    private const string UnknownToolResult = """{"error":"unknown_tool"}""";
    private const string ToolFailedResult = """{"error":"tool_failed"}""";

    private static readonly JsonSerializerOptions ResultJson = new(JsonSerializerDefaults.Web);

    private readonly IChatModel _model;
    private readonly IReadOnlyList<IAssistantTool> _tools;
    private readonly AssistantOptions _options;

    public AssistantService(IChatModel model, IEnumerable<IAssistantTool> tools, AssistantOptions options)
    {
        _model = model;
        _tools = [.. tools];
        _options = options;

        // Checked here, so a registration mistake gives a clear message instead of a dictionary error in every request.
        var repeated = _tools.GroupBy(tool => tool.Name, StringComparer.Ordinal).FirstOrDefault(group => group.Count() > 1);
        if (repeated is not null)
        {
            throw new InvalidOperationException($"Two assistant tools are registered with the name '{repeated.Key}'.");
        }
    }

    public async Task<AssistantReply> SendAsync(AssistantRequest request, AssistantCaller caller, CancellationToken cancellationToken)
    {
        var allowed = _tools.Where(tool => tool.IsAvailableTo(caller)).ToDictionary(tool => tool.Name, StringComparer.Ordinal);
        var descriptions = allowed.Values.Select(tool => new ToolDescription(tool.Name, tool.Description, tool.InputSchema)).ToList();
        var turns = new List<ToolTurn>();
        var changed = new List<string>();
        var inputTokens = 0;
        var outputTokens = 0;
        var history = TrimHistory(request.Messages, _options.MaxHistoryLength);

        for (var turn = 0; turn < _options.MaxTurns; turn++)
        {
            var reply = await _model.CompleteAsync(new ChatModelRequest(history, descriptions, [.. turns]), cancellationToken);
            inputTokens += reply.InputTokens;
            outputTokens += reply.OutputTokens;

            if (reply.ToolCalls.Count == 0)
            {
                return new AssistantReply(AssistantOutcome.Answered, reply.Text ?? string.Empty, inputTokens, outputTokens, changed);
            }

            var results = new List<ToolResult>(reply.ToolCalls.Count);
            foreach (var call in reply.ToolCalls)
            {
                results.Add(new ToolResult(call.Id, await RunAsync(allowed, call, caller, changed, cancellationToken)));
            }

            turns.Add(new ToolTurn(reply.ToolCalls, results));
        }

        return new AssistantReply(AssistantOutcome.TurnLimitReached, null, inputTokens, outputTokens, changed);
    }

    /// <summary>
    /// Keeps the newest messages that fit in <paramref name="maxLength"/> characters, whole and in order (decision 0042).
    /// The last message is always kept. It stops at the first message that does not fit, so no gap is left in the middle,
    /// then leaves out the assistant's messages at the start, so the history starts with the buyer.
    /// </summary>
    private static IReadOnlyList<ChatMessage> TrimHistory(IReadOnlyList<ChatMessage> messages, int maxLength)
    {
        if (messages.Count == 0)
        {
            return messages;
        }

        var first = messages.Count - 1;
        var length = messages[first].Text.Length;
        while (first > 0 && length + messages[first - 1].Text.Length <= maxLength)
        {
            first--;
            length += messages[first].Text.Length;
        }

        // Providers want the buyer to speak first, so a history never starts with the assistant.
        while (first < messages.Count - 1 && messages[first].Role == ChatRole.Assistant)
        {
            first++;
        }

        return first == 0 ? messages : [.. messages.Skip(first)];
    }

    private static async Task<string> RunAsync(
        Dictionary<string, IAssistantTool> allowed,
        ToolCall call,
        AssistantCaller caller,
        List<string> changed,
        CancellationToken cancellationToken)
    {
        // A tool the caller may not use is reported as missing, so the model cannot tell it exists.
        if (!allowed.TryGetValue(call.Name, out var tool))
        {
            return UnknownToolResult;
        }

        // Listed before the tool runs: a tool that fails may already have changed something.
        if (tool.Changes is { } area && !changed.Contains(area))
        {
            changed.Add(area);
        }

        try
        {
            var result = await tool.ExecuteAsync(call.Input, caller, cancellationToken);
            return JsonSerializer.Serialize(result, ResultJson);
        }
        catch (Exception exception) when (exception is not OperationCanceledException || !cancellationToken.IsCancellationRequested)
        {
            // A failed tool is one answer to the model, not the end of the conversation: it may try another way. Only a
            // cancellation by the caller ends it; a timeout inside the tool is a failure like any other.
            return ToolFailedResult;
        }
    }
}
