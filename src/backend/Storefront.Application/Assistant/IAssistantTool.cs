using System.Text.Json;

namespace Storefront.Application.Assistant;

/// <summary>
/// Who is asking. The controller builds it from the request (decision 0042); nothing in it ever comes from the model.
/// Only the three kinds below exist.
/// </summary>
public abstract record AssistantCaller
{
    private AssistantCaller()
    {
    }

    /// <summary>A visitor without an account, known only by the token of the cart cookie.</summary>
    public sealed record Guest(string CartToken) : AssistantCaller
    {
        // The token gives the cart to whoever holds it, so it never goes into a log (rule 7).
        public override string ToString() => "Guest { CartToken = *** }";
    }

    /// <summary>A signed-in buyer.</summary>
    public sealed record Customer(Guid CustomerId) : AssistantCaller;

    /// <summary>A signed-in administrator.</summary>
    public sealed record Admin() : AssistantCaller;
}

/// <summary>An action the model may ask for. Each tool checks its own input and decides itself who may use it.</summary>
public interface IAssistantTool
{
    /// <summary>The name the model asks for, for example <c>search_products</c>. Unique among the tools.</summary>
    string Name { get; }

    /// <summary>What the tool does, for the model.</summary>
    string Description { get; }

    /// <summary>The JSON schema of the input.</summary>
    JsonElement InputSchema { get; }

    /// <summary>What the storefront must read again after the tool ran, for example <c>cart</c>; <c>null</c> when it only reads.</summary>
    string? Changes { get; }

    bool IsAvailableTo(AssistantCaller caller);

    /// <summary>Runs the tool. The result is serialized to JSON for the model.</summary>
    Task<object> ExecuteAsync(JsonElement input, AssistantCaller caller, CancellationToken cancellationToken);
}
