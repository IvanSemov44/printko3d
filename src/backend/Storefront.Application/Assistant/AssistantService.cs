using System.Text.Json;

namespace Storefront.Application.Assistant;

internal sealed class AssistantService(IChatModel model, IEnumerable<IAssistantTool> tools, AssistantOptions options) : IAssistantService
{
    // The model learns only that something went wrong, never the details: they may hold internal names or data.
    private const string UnknownToolResult = """{"error":"unknown_tool"}""";
    private const string ToolFailedResult = """{"error":"tool_failed"}""";

    private static readonly JsonSerializerOptions ResultJson = new(JsonSerializerDefaults.Web);

    public async Task<AssistantReply> SendAsync(AssistantRequest request, AssistantCaller caller, CancellationToken cancellationToken)
    {
        var allowed = tools.Where(tool => tool.IsAvailableTo(caller)).ToDictionary(tool => tool.Name, StringComparer.Ordinal);
        var descriptions = allowed.Values.Select(tool => new ToolDescription(tool.Name, tool.Description, tool.InputSchema)).ToList();
        var turns = new List<ToolTurn>();
        var changed = new List<string>();
        var inputTokens = 0;
        var outputTokens = 0;

        for (var turn = 0; turn < options.MaxTurns; turn++)
        {
            var reply = await model.CompleteAsync(new ChatModelRequest(request.Messages, descriptions, [.. turns]), cancellationToken);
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

        object result;
        try
        {
            result = await tool.ExecuteAsync(call.Input, caller, cancellationToken);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            // A failed tool is one answer to the model, not the end of the conversation: it may try another way.
            return ToolFailedResult;
        }

        if (tool.Changes is { } area && !changed.Contains(area))
        {
            changed.Add(area);
        }

        return JsonSerializer.Serialize(result, ResultJson);
    }
}
