using System.ComponentModel.DataAnnotations;

namespace Storefront.Api.Requests;

/// <summary>The body of the request for a new password.</summary>
public sealed record ForgotPasswordRequest([Required, StringLength(254)] string Email);
