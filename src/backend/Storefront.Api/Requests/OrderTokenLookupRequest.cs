namespace Storefront.Api.Requests;

/// <summary>The key from the link in the email.</summary>
public sealed record OrderTokenLookupRequest(string Token);
