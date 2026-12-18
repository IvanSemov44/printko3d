using System.Text.Json.Serialization;
using Storefront.Application.Assistant;

namespace Storefront.Api.Requests;

/// <summary>One text of the conversation, written by the buyer (<c>Buyer</c>) or by the assistant (<c>Assistant</c>).</summary>
public sealed record AssistantMessageItem(
    [property: JsonConverter(typeof(JsonStringEnumConverter<ChatRole>))] ChatRole Role,
    string Text);
