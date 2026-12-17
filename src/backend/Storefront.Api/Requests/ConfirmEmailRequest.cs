using System.ComponentModel.DataAnnotations;

namespace Storefront.Api.Requests;

/// <summary>The body of the confirmation of an address: the two values of the link in the email.</summary>
public sealed record ConfirmEmailRequest(
    [Required, StringLength(254)] string Email,
    [Required, StringLength(2048)] string Token);
