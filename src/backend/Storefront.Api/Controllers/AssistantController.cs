using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Storefront.Api.Auth;
using Storefront.Api.Cart;
using Storefront.Api.Requests;
using Storefront.Api.Setup;
using Storefront.Application.Assistant;
using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;

namespace Storefront.Api.Controllers;

/// <summary>
/// The assistant of the shop (decision 0042), open to everyone like the cart. A signed-in buyer talks to it as the
/// account; a guest as the cart of the `__Host-printko-cart` cookie, which the first message creates when there is none
/// (decision 0043). Off by default (`Assistant:Enabled`): then the address answers 404 like one that does not exist.
/// Changes need the `X-Requested-With` header (403 csrf.header_required without it).
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("api/v1/assistant")]
[TypeFilter(typeof(AssistantEnabledFilter))]
public sealed class AssistantController(
    IServiceManager services, AssistantOptions options, AssistantMessageLimiter limiter) : ControllerBase
{
    /// <summary>
    /// Sends the conversation and answers the last message of the buyer. A guest without a cart gets an empty one and its
    /// cookie in the answer. Messages in one hour are limited: a buyer by the account, a guest by the cart, and every
    /// request without a known cart in one shared count.
    /// </summary>
    /// <remarks>
    /// Errors: 400 validation.failed (no messages, more than 100, the last one not the buyer's, an empty text or one longer
    /// than the limit of the shop), 403 csrf.header_required, 404 when the assistant is off, 429 (too many messages in
    /// this hour).
    /// </remarks>
    [HttpPost("messages")]
    [ProducesResponseType<AssistantReplyDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<AssistantReplyDto>> Send(SendAssistantMessageRequest request, CancellationToken cancellationToken)
    {
        Validate(request);

        // Who asks comes only from the cookies of the request, never from the body (decision 0042).
        var customerId = await CustomerSession.IdAsync(HttpContext);
        var cartToken = customerId is null
            ? await services.Cart.FindCartTokenAsync(CartCookie.Read(Request), cancellationToken)
            : null;
        var allowed = (customerId, cartToken) switch
        {
            ({ } id, _) => limiter.TryTakeForCustomer(id),
            (null, { } token) => limiter.TryTakeForCart(token),
            _ => limiter.TryTakeWithoutCart(),
        };
        if (!allowed)
        {
            // An empty 429 becomes a ProblemDetails in the pipeline, like the other limits.
            return StatusCode(StatusCodes.Status429TooManyRequests);
        }

        AssistantCaller caller = customerId is { } customer
            ? new AssistantCaller.Customer(customer)
            : new AssistantCaller.Guest(cartToken ?? await NewCartAsync(cancellationToken));
        var messages = request.Messages.Select(message => new ChatMessage(message.Role, message.Text)).ToList();
        var reply = await services.Assistant.SendAsync(new AssistantRequest(messages), caller, cancellationToken);
        return Ok(AssistantReplyDto.From(reply));
    }

    // Only after the limit, so refused requests leave no carts behind (decision 0043).
    private async Task<string> NewCartAsync(CancellationToken cancellationToken)
    {
        var token = await services.Cart.CreateEmptyCartAsync(cancellationToken);
        CartCookie.Write(Response, token);
        return token;
    }

    private void Validate(SendAssistantMessageRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        var messages = request.Messages ?? [];
        if (messages.Count == 0)
        {
            errors["messages"] = ["At least one message is required."];
        }
        else if (messages.Count > SendAssistantMessageRequest.MaxMessages)
        {
            errors["messages"] = [$"At most {SendAssistantMessageRequest.MaxMessages} messages are allowed."];
        }
        else if (messages[^1]?.Role != ChatRole.Buyer)
        {
            errors["messages"] = ["The last message must be the buyer's."];
        }

        for (var index = 0; index < messages.Count && index < SendAssistantMessageRequest.MaxMessages; index++)
        {
            // JSON can hold a null where the type says it cannot.
            var message = messages[index];
            if (message is null)
            {
                errors[$"messages[{index}]"] = ["The message is required."];
                continue;
            }

            if (!Enum.IsDefined(message.Role))
            {
                errors[$"messages[{index}].role"] = ["The role must be Buyer or Assistant."];
            }

            if (string.IsNullOrWhiteSpace(message.Text))
            {
                errors[$"messages[{index}].text"] = ["The text is required."];
            }
            else if (message.Text.Length > options.MaxMessageLength)
            {
                errors[$"messages[{index}].text"] = [$"The text must be at most {options.MaxMessageLength} characters."];
            }
        }

        if (errors.Count > 0)
        {
            throw new ValidationFailedException("The conversation is not valid.", errors);
        }
    }

    /// <summary>
    /// Answers 404 before the body is read, so an assistant that is off looks like an address that does not exist, even
    /// to a request with a wrong body.
    /// </summary>
    internal sealed class AssistantEnabledFilter(AssistantOptions options) : IResourceFilter
    {
        public void OnResourceExecuting(ResourceExecutingContext context)
        {
            if (!options.Enabled)
            {
                context.Result = new NotFoundResult();
            }
        }

        public void OnResourceExecuted(ResourceExecutedContext context)
        {
        }
    }
}
