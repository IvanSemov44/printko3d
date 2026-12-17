using System.ComponentModel.DataAnnotations;

namespace Storefront.Api.Requests;

/// <summary>A parcel up to <paramref name="MaxWeightGrams"/> costs <paramref name="Price"/> in the smallest unit of the store currency.</summary>
public sealed record ShippingStepRequest(
    [Range(1, 1_000_000)] int MaxWeightGrams,
    [Range(0, 100_000_000)] long Price);
