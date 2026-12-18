using System.Threading.RateLimiting;
using Storefront.Application.Assistant;

namespace Storefront.Api.Setup;

/// <summary>
/// Messages to the assistant in one hour (task 40c-3, decision 0043). The controller asks it once it knows who asks: a
/// middleware policy runs before the buyer's session is read and cannot tell a real cart from a made-up cookie. A buyer
/// is counted by the account, a guest by a cart that exists, and every request without one in a single shared count with
/// its own, higher limit.
/// The counts live in memory and hold for one instance of the API, like the limits of orders.
/// </summary>
public sealed class AssistantMessageLimiter(AssistantOptions options) : IDisposable
{
    private const string AnonymousKey = "anonymous";

    // The key of a guest holds the cart token. It stays in memory and never goes into a log (rule 7).
    private readonly PartitionedRateLimiter<(string Key, int PerHour)> _limiter =
        PartitionedRateLimiter.Create<(string Key, int PerHour), (string Key, int PerHour)>(partition =>
            RateLimitPartition.GetFixedWindowLimiter(partition, key => new FixedWindowRateLimiterOptions
            {
                PermitLimit = key.PerHour,
                Window = TimeSpan.FromHours(1),
                QueueLimit = 0,
            }));

    public bool TryTakeForCustomer(Guid customerId) => TryTake($"customer:{customerId}", options.CustomerMessagesPerHour);

    public bool TryTakeForCart(string cartToken) => TryTake($"cart:{cartToken}", options.GuestMessagesPerHour);

    public bool TryTakeWithoutCart() => TryTake(AnonymousKey, options.NewGuestMessagesPerHour);

    public void Dispose() => _limiter.Dispose();

    private bool TryTake(string key, int perHour)
    {
        using var lease = _limiter.AttemptAcquire((key, perHour));
        return lease.IsAcquired;
    }
}
