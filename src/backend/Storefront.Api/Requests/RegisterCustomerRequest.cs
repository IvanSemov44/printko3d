using System.ComponentModel.DataAnnotations;

namespace Storefront.Api.Requests;

/// <summary>The body of the registration of a buyer.</summary>
public sealed record RegisterCustomerRequest(
    [Required, EmailAddress, StringLength(254)] string Email,
    [Required, StringLength(256)] string Password,
    [Required, StringLength(200)] string Name);
