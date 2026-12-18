namespace Storefront.Application.Assistant;

/// <summary>A message to the assistant: the texts of the conversation, the last one being the buyer's. The controller checks it (task 40c); the loop does not.</summary>
public sealed record AssistantRequest(IReadOnlyList<ChatMessage> Messages);

public enum AssistantOutcome
{
    Answered,

    /// <summary>The model asked for tools <see cref="AssistantOptions.MaxTurns"/> times without answering. The storefront shows its own text.</summary>
    TurnLimitReached,
}

/// <summary>
/// The answer of the assistant. <see cref="Text"/> is <c>null</c> unless <see cref="Outcome"/> is
/// <see cref="AssistantOutcome.Answered"/>. <see cref="Changed"/> lists what the storefront must read again, each once.
/// </summary>
public sealed record AssistantReply(AssistantOutcome Outcome, string? Text, int InputTokens, int OutputTokens, IReadOnlyList<string> Changed);

/// <summary>Settings of the assistant. Bound from the <c>Assistant</c> section.</summary>
public sealed class AssistantOptions
{
    public const string SectionName = "Assistant";

    /// <summary>Calls of the model for one message of the buyer (decision 0042). Several tools in one answer are one call.</summary>
    public int MaxTurns { get; set; } = 5;

    public const int LowestMaxTurns = 1;

    public const int HighestMaxTurns = 20;

    public static string InvalidMessage => $"Assistant:MaxTurns must be between {LowestMaxTurns} and {HighestMaxTurns}.";

    public static bool IsValid(AssistantOptions options) => options.MaxTurns is >= LowestMaxTurns and <= HighestMaxTurns;
}

/// <summary>Runs the loop model, tool, model for one message (decision 0042).</summary>
public interface IAssistantService
{
    Task<AssistantReply> SendAsync(AssistantRequest request, AssistantCaller caller, CancellationToken cancellationToken);
}
