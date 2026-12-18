using System.Text.Json.Serialization;

namespace Storefront.Application.Assistant;

/// <summary>
/// The answer of the assistant for the browser. <paramref name="Text"/> is <c>null</c> unless <paramref name="Outcome"/> is
/// <c>Answered</c>; at <c>TurnLimitReached</c> the storefront shows its own text. <paramref name="Changed"/> lists what the
/// storefront must read again, for example <c>cart</c>. The tokens stay on the server.
/// </summary>
public sealed record AssistantReplyDto(
    [property: JsonConverter(typeof(JsonStringEnumConverter<AssistantOutcome>))] AssistantOutcome Outcome,
    string? Text,
    IReadOnlyList<string> Changed)
{
    public static AssistantReplyDto From(AssistantReply reply) => new(reply.Outcome, reply.Text, reply.Changed);
}
