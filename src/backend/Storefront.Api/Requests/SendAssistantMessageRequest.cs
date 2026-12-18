namespace Storefront.Api.Requests;

/// <summary>
/// The conversation as the browser keeps it, oldest first, the last message being the buyer's. Only texts: the browser
/// never sends a tool call or a tool result (decision 0042). The server leaves out the oldest messages that do not fit.
/// </summary>
public sealed record SendAssistantMessageRequest(IReadOnlyList<AssistantMessageItem> Messages)
{
    /// <summary>The most messages in one request, so the body stays small. Not a setting: it guards the server.</summary>
    public const int MaxMessages = 100;
}

