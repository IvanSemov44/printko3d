using System.Text.Json;

namespace Storefront.Application.Assistant;

/// <summary>Who wrote a message of the conversation. There is no role for a tool: the browser can never send a tool result.</summary>
public enum ChatRole
{
    Buyer,
    Assistant,
}

/// <summary>One text of the conversation, as the browser keeps it (decision 0042, "the history from the browser is only text").</summary>
public sealed record ChatMessage(ChatRole Role, string Text);

/// <summary>What the model is told about a tool it may ask for. <see cref="InputSchema"/> is a JSON schema of the input.</summary>
public sealed record ToolDescription(string Name, string Description, JsonElement InputSchema);

/// <summary>A request of the model to run a tool. <see cref="Id"/> is the model's number for it, to pair it with its result.</summary>
public sealed record ToolCall(string Id, string Name, JsonElement Input);

/// <summary>The result of one <see cref="ToolCall"/>, as JSON text.</summary>
public sealed record ToolResult(string CallId, string Content);

/// <summary>One turn of the current message in which the model asked for tools, with the results of all of them.</summary>
public sealed record ToolTurn(IReadOnlyList<ToolCall> Calls, IReadOnlyList<ToolResult> Results);

/// <summary>
/// Everything the model sees: the texts of the conversation, the tools it may ask for and the turns with tools of the
/// current message, in order.
/// </summary>
public sealed record ChatModelRequest(IReadOnlyList<ChatMessage> History, IReadOnlyList<ToolDescription> Tools, IReadOnlyList<ToolTurn> ToolTurns);

/// <summary>
/// The model's answer: a text when <see cref="ToolCalls"/> is empty, otherwise one or more requests for tools. The tokens
/// are those of this one call.
/// </summary>
public sealed record ChatModelReply(string? Text, IReadOnlyList<ToolCall> ToolCalls, int InputTokens, int OutputTokens);

/// <summary>
/// A language model behind a provider (decision 0042). The test model works without a key and without a network; a real
/// one replaces it without a change in <c>AssistantService</c>.
/// </summary>
public interface IChatModel
{
    Task<ChatModelReply> CompleteAsync(ChatModelRequest request, CancellationToken cancellationToken);
}
