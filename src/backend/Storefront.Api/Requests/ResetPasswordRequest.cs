using System.ComponentModel.DataAnnotations;

namespace Storefront.Api.Requests;

/// <summary>The body of the new password: the two values of the link in the email and the password.</summary>
public sealed record ResetPasswordRequest(
    [Required, StringLength(254)] string Email,
    [Required, StringLength(2048)] string Token,
    [Required, StringLength(256)] string NewPassword);
