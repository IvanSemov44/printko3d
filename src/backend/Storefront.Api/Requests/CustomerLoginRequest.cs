using System.ComponentModel.DataAnnotations;

namespace Storefront.Api.Requests;

/// <summary>The body of the sign-in of a buyer.</summary>
public sealed record CustomerLoginRequest(
    [Required, StringLength(254)] string Email,
    [Required, StringLength(256)] string Password);
