using System.Text.Json.Serialization;
using Storefront.Application.Assistant;

namespace Storefront.Api.Requests;

/// <summary>
/// One text of the conversation, written by the buyer (<c>Buyer</c>) or by the assistant (<c>Assistant</c>). Both fields
/// are required: a missing role would otherwise read as <c>Buyer</c>, the first value of the enum.
/// </summary>
public sealed record AssistantMessageItem(
    [property: JsonRequired, JsonConverter(typeof(JsonStringEnumConverter<ChatRole>))] ChatRole Role,
    [property: JsonRequired] string Text);
