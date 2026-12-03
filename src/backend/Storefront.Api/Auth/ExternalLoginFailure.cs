using Microsoft.AspNetCore.Authentication;
using Storefront.Application.Orders;

namespace Storefront.Api.Auth;

/// <summary>
/// What happens when the answer of a social provider cannot be used: a wrong secret, a refusal on the screen of the provider, a lost
/// cookie or a forged answer. The buyer goes back to the sign-in page of the shop with a code it knows, and the response holds nothing
/// internal (D76). The address of the shop comes from the settings, as in <see cref="ExternalLoginAddress"/>, never from the request.
/// </summary>
internal static class ExternalLoginFailure
{
    public const string Code = "external_failed";

    public static Task RedirectAsync(RemoteFailureContext context)
    {
        var services = context.HttpContext.RequestServices;
        // Only the scheme and the kind of the failure: its text can hold what the provider said, and the query holds the code and the state.
        services.GetRequiredService<ILoggerFactory>()
            .CreateLogger(typeof(ExternalLoginFailure))
            .LogWarning(
                "A sign-in through {Scheme} failed: {Failure}",
                context.Scheme.Name,
                context.Failure?.GetType().Name ?? "unknown");

        var shop = services.GetRequiredService<OrderOptions>().StorefrontUrl.TrimEnd('/');
        context.Response.Redirect($"{shop}/account/login?error={Code}");
        context.HandleResponse();
        return Task.CompletedTask;
    }
}
