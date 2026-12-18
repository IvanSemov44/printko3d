using System.Text.Json;
using Storefront.Application.Assistant;

namespace Storefront.Infrastructure.Assistant;

/// <summary>
/// The test model (decision 0042): no network, no key and the same answer for the same request, so the loop runs locally,
/// in the tests and in the demo. It asks for the first tool it is offered with the buyer's text, then answers with the
/// result; offered no tool, it repeats the buyer's text. The tokens are the words in and out, so the cost can be counted.
/// </summary>
public sealed class TestChatModel : IChatModel
{
    public const string CallId = "test-call-1";

    public Task<ChatModelReply> CompleteAsync(ChatModelRequest request, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var buyerText = request.History.LastOrDefault(message => message.Role == ChatRole.Buyer)?.Text ?? string.Empty;
        var inputTokens = request.History.Sum(message => CountWords(message.Text))
            + request.ToolTurns.SelectMany(turn => turn.Results).Sum(result => CountWords(result.Content));

        if (request.ToolTurns.Count > 0)
        {
            return Task.FromResult(Answer(request.ToolTurns[^1].Results[^1].Content, inputTokens));
        }

        if (request.Tools.Count > 0)
        {
            var input = JsonSerializer.SerializeToElement(new { text = buyerText });
            var call = new ToolCall(CallId, request.Tools[0].Name, input);
            return Task.FromResult(new ChatModelReply(null, [call], inputTokens, CountWords(input.GetRawText())));
        }

        return Task.FromResult(Answer(buyerText, inputTokens));
    }

    private static ChatModelReply Answer(string text, int inputTokens) => new(text, [], inputTokens, CountWords(text));

    private static int CountWords(string text) =>
        text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length;
}
