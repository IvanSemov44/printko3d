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

    /// <summary>Off unless the environment turns it on (decision 0042). Off means the addresses of the assistant are 404.</summary>
    public bool Enabled { get; set; }

    /// <summary>Characters in one message of the conversation. A longer one is refused by the controller.</summary>
    public int MaxMessageLength { get; set; } = 1000;

    public const int LowestMaxMessageLength = 1;

    public const int HighestMaxMessageLength = 4000;

    /// <summary>
    /// Characters of the whole conversation the model is given. Older messages are left out whole; it is never less than
    /// <see cref="MaxMessageLength"/>, so the last message always fits.
    /// </summary>
    public int MaxHistoryLength { get; set; } = 8000;

    public const int LowestMaxHistoryLength = 1000;

    public const int HighestMaxHistoryLength = 50_000;

    /// <summary>Messages in one hour for a guest, counted by the cart of the cookie.</summary>
    public int GuestMessagesPerHour { get; set; } = 20;

    /// <summary>
    /// Messages in one hour shared by every request without a known cart: the first message of a new guest, or of one whose
    /// cart was cleaned up. Higher than <see cref="GuestMessagesPerHour"/>, so one client cannot easily use it up for all
    /// new guests (decision 0043).
    /// </summary>
    public int NewGuestMessagesPerHour { get; set; } = 300;

    /// <summary>Messages in one hour for a signed-in buyer, counted by the account.</summary>
    public int CustomerMessagesPerHour { get; set; } = 60;

    public const int LowestMessagesPerHour = 1;

    public const int HighestMessagesPerHour = 1000;

    public static string InvalidMessage =>
        $"Assistant:MaxTurns must be between {LowestMaxTurns} and {HighestMaxTurns}, "
        + $"Assistant:MaxMessageLength between {LowestMaxMessageLength} and {HighestMaxMessageLength}, "
        + $"Assistant:MaxHistoryLength between {LowestMaxHistoryLength} and {HighestMaxHistoryLength} "
        + "and not less than Assistant:MaxMessageLength, "
        + "and Assistant:GuestMessagesPerHour, Assistant:NewGuestMessagesPerHour and Assistant:CustomerMessagesPerHour "
        + $"between {LowestMessagesPerHour} and {HighestMessagesPerHour}.";

    public static bool IsValid(AssistantOptions options) =>
        options.MaxTurns is >= LowestMaxTurns and <= HighestMaxTurns
        && options.MaxMessageLength is >= LowestMaxMessageLength and <= HighestMaxMessageLength
        && options.MaxHistoryLength is >= LowestMaxHistoryLength and <= HighestMaxHistoryLength
        && options.MaxHistoryLength >= options.MaxMessageLength
        && options.GuestMessagesPerHour is >= LowestMessagesPerHour and <= HighestMessagesPerHour
        && options.NewGuestMessagesPerHour is >= LowestMessagesPerHour and <= HighestMessagesPerHour
        && options.CustomerMessagesPerHour is >= LowestMessagesPerHour and <= HighestMessagesPerHour;
}

/// <summary>Runs the loop model, tool, model for one message (decision 0042).</summary>
public interface IAssistantService
{
    Task<AssistantReply> SendAsync(AssistantRequest request, AssistantCaller caller, CancellationToken cancellationToken);
}
