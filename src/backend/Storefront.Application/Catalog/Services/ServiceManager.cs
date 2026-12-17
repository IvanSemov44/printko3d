using Storefront.Application.Assistant;
using Storefront.Application.Carts;
using Storefront.Application.Contracts;
using Storefront.Application.Orders;
using Storefront.Application.Payments;
using Storefront.Application.Shipping;

namespace Storefront.Application.Catalog;

public sealed class ServiceManager(
    IRepositoryManager repositories,
    IImageStorage imageStorage,
    IOrderNumberGenerator? orderNumbers = null,
    TimeProvider? timeProvider = null,
    OrderOptions? orderOptions = null,
    IShippingProvider? shippingProvider = null,
    PaymentOptions? paymentOptions = null,
    IPaymentProvider? paymentProvider = null,
    IPaymentSimulator? paymentSimulator = null,
    OrderLookupThrottle? lookupThrottle = null,
    IChatModel? chatModel = null,
    IEnumerable<IAssistantTool>? assistantTools = null,
    AssistantOptions? assistantOptions = null) : IServiceManager
{
    private readonly Lazy<ICategoryService> _category = new(() => new CategoryService(repositories));
    private readonly Lazy<IProductService> _product = new(() => new ProductService(repositories));
    private readonly Lazy<IProductVariantService> _productVariants = new(() => new ProductVariantService(repositories));
    private readonly Lazy<IProductImageService> _productImages = new(() => new ProductImageService(repositories, imageStorage));

    private readonly Lazy<IStoreSettingsService> _storeSettings = new(() => new StoreSettingsService(repositories));
    private readonly Lazy<ICatalogReadService> _catalog = new(() => new CatalogReadService(repositories));
    private readonly Lazy<ICartService> _cart = new(() => new CartService(repositories));

    // The order and shipping settings are optional so that code which only needs the catalog does not have to build
    // them; the API registers the real ones. Without a provider no delivery method is offered.
    private readonly Lazy<IOrderService> _orders = new(() => new OrderService(
        repositories,
        orderNumbers ?? new RandomOrderNumberGenerator(),
        timeProvider ?? TimeProvider.System,
        orderOptions ?? new OrderOptions(),
        shippingProvider ?? new NoShippingProvider(),
        paymentOptions ?? new PaymentOptions()));

    // Without a provider the service cannot be built; the API always registers the real ones.
    private readonly Lazy<IPaymentService> _payments = new(() => new PaymentService(
        repositories,
        paymentProvider ?? throw new InvalidOperationException("No payment provider is registered."),
        paymentSimulator ?? throw new InvalidOperationException("No payment simulator is registered."),
        timeProvider ?? TimeProvider.System,
        paymentOptions ?? new PaymentOptions(),
        orderOptions ?? new OrderOptions()));

    private readonly Lazy<IOrderLookupService> _orderLookup = new(() => new OrderLookupService(
        repositories,
        lookupThrottle ?? new OrderLookupThrottle(timeProvider ?? TimeProvider.System, orderOptions ?? new OrderOptions())));

    private readonly Lazy<IOrderStatusService> _orderStatuses = new(() => new OrderStatusService(repositories, orderOptions ?? new OrderOptions()));

    private readonly Lazy<IOrderAdminService> _orderAdmin = new(() => new OrderAdminService(
        repositories,
        new OrderStatusService(repositories, orderOptions ?? new OrderOptions())));

    private readonly Lazy<ICustomerOrderService> _customerOrders = new(() => new CustomerOrderService(repositories));

    private readonly Lazy<IShippingService> _shipping = new(() => new ShippingService(
        repositories,
        shippingProvider ?? new NoShippingProvider()));

    private readonly Lazy<IShippingTariffService> _shippingTariff = new(() => new ShippingTariffService(repositories));

    // Without a model the service cannot be built; the API always registers one. No tool is a valid set: the model only talks.
    private readonly Lazy<IAssistantService> _assistant = new(() => new AssistantService(
        chatModel ?? throw new InvalidOperationException("No chat model is registered."),
        assistantTools ?? [],
        assistantOptions ?? new AssistantOptions()));

    public ICategoryService Category => _category.Value;

    public IProductService Product => _product.Value;

    public IProductVariantService ProductVariants => _productVariants.Value;

    public IProductImageService ProductImages => _productImages.Value;

    public IStoreSettingsService StoreSettings => _storeSettings.Value;

    public ICatalogReadService Catalog => _catalog.Value;

    public ICartService Cart => _cart.Value;

    public IOrderService Orders => _orders.Value;

    public IShippingService Shipping => _shipping.Value;

    public IPaymentService Payments => _payments.Value;

    public IShippingTariffService ShippingTariff => _shippingTariff.Value;

    public IOrderStatusService OrderStatuses => _orderStatuses.Value;

    public IOrderLookupService OrderLookup => _orderLookup.Value;

    public IOrderAdminService OrderAdmin => _orderAdmin.Value;

    public ICustomerOrderService CustomerOrders => _customerOrders.Value;

    public IAssistantService Assistant => _assistant.Value;
}
