using Storefront.Application.Catalog;
using Storefront.Domain.Catalog;

namespace Storefront.Application.Seeding;

public sealed record PlannedCategory(string Name, string Slug, string Description, int SortOrder);

public sealed record PlannedVariant(
    string Sku,
    string Name,
    long Price,
    long? CompareAtPrice,
    int WeightGrams,
    int? StockQuantity,
    IReadOnlyDictionary<string, string> Attributes,
    int SortOrder);

public sealed record PlannedProduct(
    string CategorySlug,
    string Name,
    string Slug,
    string ShortDescription,
    string Description,
    FulfilmentType FulfilmentType,
    int? LeadTimeDays,
    ProductStatus Status,
    IReadOnlyList<PlannedVariant> Variants);

/// <summary>A step of the demo delivery tariff: up to this weight, this price (smallest currency unit).</summary>
public sealed record PlannedShippingStep(int MaxWeightGrams, long Price);

public sealed record DemoCatalogPlan(IReadOnlyList<PlannedCategory> Categories, IReadOnlyList<PlannedProduct> Products);

/// <summary>
/// The fixed demo catalog. Names, slugs, SKUs and base prices are literals. The other numbers (weights, stock, old
/// prices) come from a <see cref="Random"/> with a fixed seed that is always drawn in the same order, so every run
/// gives the same plan. The text reads like a real shop so the demo can be shown to people, and is Bulgarian: it is
/// data, not UI text. The store settings keep <c>IsDemo</c>, so the shop still says it is a demo. Each description ends
/// with the author and licence of its photos (assets/demo-images/CREDITS.md).
/// </summary>
public static class DemoCatalog
{
    public const int RandomSeed = 42;

    /// <summary>How many images every demo product has. The files are in assets/demo-images, see <see cref="ImageKey"/>.</summary>
    public const int ImagesPerProduct = 3;

    /// <summary>
    /// The storage key of image number <paramref name="number"/> (from 1) of a demo product. The same path, under
    /// assets/demo-images, is where the file is kept in the repository.
    /// </summary>
    public static string ImageKey(string categorySlug, string productSlug, int number) =>
        $"demo/{categorySlug}/{productSlug}-{number}.jpg";

    public static readonly NewStoreSettings Settings = new(
        StoreName: "Принтко 3Д",
        DefaultCurrency: "EUR",
        DefaultLocale: "bg",
        ContactEmail: "demo@example.com",
        ContactPhone: "+359 000 000 000",
        PrimaryColor: "#F25A18",
        IsDemo: true);

    /// <summary>The demo tariff of delivery to the address, in EUR cents. The first values of a real store are its own.</summary>
    public static readonly IReadOnlyList<PlannedShippingStep> ShippingSteps =
    [
        new(1_000, 600),
        new(5_000, 900),
        new(20_000, 1_500),
    ];

    private const string Toys = "toys";
    private const string Figurines = "figurines";
    private const string Decor = "decor";
    private const string Gifts = "gifts";

    private static readonly Dictionary<string, string> Colors = new()
    {
        ["WHT"] = "Бял",
        ["BLK"] = "Черен",
        ["BLU"] = "Син",
        ["GRN"] = "Зелен",
        ["YEL"] = "Жълт",
        ["GRY"] = "Сив",
    };

    private static readonly Dictionary<string, string> Sizes = new()
    {
        ["S"] = "Малка",
        ["L"] = "Голяма",
    };

    private static readonly string[] BothSizes = ["S", "L"];

    private static readonly PlannedCategory[] CategoryList =
    [
        new("Играчки и пъзели", Toys, "Подвижни играчки и пъзели, отпечатани от PLA. Без лепило и без сглобяване.", 1),
        new("Фигурки", Figurines, "Фигурки на животни за бюрото, рафта или за подарък. Два размера и няколко цвята.", 2),
        new("Декорация", Decor, "Купи, пана и предмети за дома с форми, които трудно се правят по друг начин.", 3),
        new("Подаръци", Gifts, "Малки практични подаръци: ключодържатели, поставки и предмети за бюрото.", 4),
    ];

    // The colours of each product follow its photos: the first colour is the one on the primary photo.
    private static readonly Spec[] Specs =
    [
        new(Toys, "flexi-axolotl", "Гъвкав аксолотъл", "TOY-AXOLOTL", 1800,
            "Подвижен аксолотъл от отделни звена, които се огъват във всички посоки.",
            "Аксолотълът е отпечатан наведнъж, със звена, свързани помежду си още на принтера, затова се огъва и извива като истински. "
            + "Пластмасата преминава от синьо към розово. Дължина около 25 см. Подходящ за деца над 3 години.",
            "Cristian Jeronimo (CC BY 4.0)",
            FulfilmentType.MadeToOrder, 4, ProductStatus.Published, [], []),
        new(Toys, "maze-puzzle", "Пъзел „Лабиринт“", "TOY-MAZE", 1200,
            "Квадратен лабиринт за малко топче или за проследяване с пръст.",
            "Лабиринт с високи стени и един правилен път. Малкият е 8 на 8 полета, а големият 10 на 10. "
            + "Отпечатан от PLA с гладко дъно, така че топчето се търкаля леко.",
            "Sumanbargavr (CC BY-SA 4.0)",
            FulfilmentType.InStock, null, ProductStatus.Published, ["GRN"], BothSizes),
        new(Toys, "articulated-elephant", "Подвижно слонче", "TOY-ELEPHANT", 2200,
            "Слонче с подвижни крака, глава и хобот.",
            "Ставите са отпечатани на място и се движат веднага, без сглобяване. Слончето стои право, сяда и вдига хобот. "
            + "Дължина около 12 см.",
            "C13m3n7 (CC BY-SA 4.0)",
            FulfilmentType.MadeToOrder, 5, ProductStatus.Published, ["GRN"], []),
        new(Toys, "toy-boat", "Корабче", "TOY-BOAT", 900,
            "Малко корабче с кабина, комин и прозорчета.",
            "Корабчето е дълго 6 см и плава във ваната. Детайлите са фини: прозорци, комин, котва и малко сандъче на кърмата.",
            "3DBenchy (CC BY 2.0)",
            FulfilmentType.InStock, null, ProductStatus.Published, ["GRY", "BLK"], []),
        new(Toys, "robot-toy", "Мини робот", "TOY-ROBOT", 1000,
            "Робот с размер 4 см, вече не се предлага.",
            "Малък робот с ретро вид за рафта или за бюрото. Моделът е спрян от продажба.",
            "Gary C Martin (CC BY 2.0)",
            FulfilmentType.InStock, null, ProductStatus.Archived, ["BLU", "WHT"], []),
        new(Figurines, "squirrel-figurine", "Фигурка „Катерица“", "FIG-SQUIRREL", 1400,
            "Пухкава катерица с голяма опашка.",
            "Катерицата държи лешник и гледа право към вас. Малката е 6 см, а голямата 10 см. Добра е за бюро или детска стая.",
            "Creative Tools (CC BY 2.0)",
            FulfilmentType.InStock, null, ProductStatus.Published, ["YEL", "BLU"], BothSizes),
        new(Figurines, "low-poly-bunny", "Зайче в стил low poly", "FIG-BUNNY", 1300,
            "Зайче от равни стени и остри ръбове.",
            "Ръбовете хващат светлината различно от всяка страна, затова зайчето изглежда като скулптура. "
            + "Малкото се събира в шепа, а голямото е 12 см.",
            "Creative Tools (CC BY 2.0)",
            FulfilmentType.InStock, null, ProductStatus.Published, ["YEL"], BothSizes),
        new(Figurines, "octopus-figurine", "Фигурка „Октопод“", "FIG-OCTOPUS", 2400,
            "Октопод с осем извити пипала.",
            "Всяко пипало е извито различно, а върховете му се навиват на спирала. Отпечатан без опори, затова повърхността е чиста. "
            + "Голямата фигурка е около 15 см в обхват.",
            "syvwlch (CC BY 2.0)",
            FulfilmentType.MadeToOrder, 6, ProductStatus.Published, ["WHT"], BothSizes),
        new(Figurines, "owl-figurine", "Фигурка „Бухал“", "FIG-OWL", 1500,
            "Бухал на клон с изрязани пера.",
            "Бухалът седи на клон, а перата му са изрязани едно по едно. Белият изглежда като порцелан, а черният и зеленият блестят. "
            + "Малкият е 7 см, а големият 11 см.",
            "John Abella (CC BY 2.0)",
            FulfilmentType.InStock, null, ProductStatus.Published, ["WHT", "GRN", "BLK"], BothSizes),
        new(Figurines, "lucky-cat", "Котка на късмета", "FIG-LUCKYCAT", 1900,
            "Котка с вдигната лапа, японски символ на късмета.",
            "Котката маха с лапа за добър късмет и добри приходи. Подходяща за витрина, каса или бюро.",
            "Sumanbargavr (CC BY-SA 4.0)",
            FulfilmentType.MadeToOrder, 7, ProductStatus.Draft, ["WHT"], BothSizes),
        new(Decor, "wave-bowl", "Купа „Вълна“", "DEC-BOWL", 2800,
            "Купа с извити стени като вълна.",
            "Стените се извиват на вълни от дъното до ръба. Подходяща за плодове, ключове или като украса. "
            + "Диаметър около 18 см. Не е за храна и не е за съдомиялна.",
            "Sumanbargavr (CC BY-SA 4.0)",
            FulfilmentType.InStock, null, ProductStatus.Published, [], []),
        new(Decor, "lion-wall-plaque", "Пано „Лъв“", "DEC-LION", 3200,
            "Глава на лъв за стена, с дълбок релеф.",
            "Гривата и лицето са с дълбок релеф, който дава сенки при странична светлина. Отзад има отвор за закачане. "
            + "Ширина около 20 см.",
            "Sumanbargavr (CC BY-SA 4.0)",
            FulfilmentType.InStock, null, ProductStatus.Published, [], [], ZeroStock: true),
        new(Decor, "voronoi-sphere", "Сфера „Вороной“", "DEC-VORONOI", 2000,
            "Ажурна сфера по математическия модел на Вороной.",
            "Сферата е от свързани клетки с различна големина, които хвърлят шарени сенки. Диаметър 8 см. "
            + "Подходяща за рафт или като подарък за любител на математиката.",
            "Gary C Martin (CC BY 2.0), Till Westermayer (CC BY-SA 2.0), US Embassy South Africa (обществено достояние)",
            FulfilmentType.MadeToOrder, 3, ProductStatus.Published, [], []),
        new(Gifts, "cat-keychain", "Ключодържател „Коте“", "GFT-CATKEY", 800,
            "Двуцветно коте с халка за ключове.",
            "Котето е отпечатано в два цвята наведнъж, без боядисване. Високо е 5 см и е леко, така че не тежи на ключовете.",
            "kentstatesms (CC BY 2.0)",
            FulfilmentType.InStock, null, ProductStatus.Published, [], []),
        new(Gifts, "monkey-pen-cup", "Чаша за моливи „Маймунка“", "GFT-PENCUP", 1600,
            "Чаша за моливи с маймунки по стените.",
            "По стените има релеф на маймунки сред листа. Събира моливи, четки или малко растение в саксия. Височина 9 см.",
            "Sumanbargavr (CC BY-SA 4.0)",
            FulfilmentType.InStock, null, ProductStatus.Published, [], []),
        new(Gifts, "trefoil-knot", "Безкраен възел", "GFT-KNOT", 1700,
            "Прозрачен възел без начало и край.",
            "Възелът е от прозрачна пластмаса, която пречупва светлината. Красива украса за бюро и подарък за любители на математиката. "
            + "Ширина 8 см.",
            "Nevit Dilmen (CC BY-SA 3.0)",
            FulfilmentType.InStock, null, ProductStatus.Published, [], []),
    ];

    public static DemoCatalogPlan Build()
    {
        var random = new Random(RandomSeed);
        var products = Specs.Select(spec => BuildProduct(spec, random)).ToList();
        return new DemoCatalogPlan(CategoryList, products);
    }

    private static PlannedProduct BuildProduct(Spec spec, Random random)
    {
        var variants = new List<PlannedVariant>();
        var sortOrder = 0;
        foreach (var color in OrNone(spec.Colors))
        {
            foreach (var size in OrNone(spec.Sizes))
            {
                variants.Add(BuildVariant(spec, color, size, spec.BasePrice, sortOrder++, random));
            }
        }

        return new PlannedProduct(
            spec.Category,
            spec.Name,
            spec.Slug,
            spec.ShortDescription,
            $"{spec.Description}\n\nСнимки: {spec.PhotoCredit}, Wikimedia Commons.",
            spec.Type,
            spec.Lead,
            spec.Status,
            variants);
    }

    private static PlannedVariant BuildVariant(
        Spec spec, string? color, string? size, long basePrice, int sortOrder, Random random)
    {
        var price = basePrice + (size == "L" ? RoundDown(basePrice / 2) : 0);
        var weight = random.Next(30, 601);
        var stockDraw = random.Next(1, 41);
        var compareDraw = random.Next(5);

        var attributes = new Dictionary<string, string>();
        var nameParts = new List<string>();
        var sku = spec.Sku;
        if (color is not null)
        {
            attributes["color"] = Colors[color];
            nameParts.Add(Colors[color]);
            sku += "-" + color;
        }

        if (size is not null)
        {
            attributes["size"] = Sizes[size];
            nameParts.Add(Sizes[size].ToLowerInvariant());
            sku += "-" + size;
        }

        var stock = spec.Type == FulfilmentType.MadeToOrder ? (int?)null : spec.ZeroStock ? 0 : stockDraw;
        long? compareAt = compareDraw == 0 ? price + Math.Max(50, RoundDown(price / 5)) : null;
        return new PlannedVariant(
            sku,
            nameParts.Count > 0 ? string.Join(", ", nameParts) : "Стандартен",
            price,
            compareAt,
            weight,
            stock,
            attributes,
            sortOrder);
    }

    private static string?[] OrNone(string[] codes) => codes.Length > 0 ? [.. codes] : [null];

    private static long RoundDown(long value) => value / 50 * 50;

    private sealed record Spec(
        string Category,
        string Slug,
        string Name,
        string Sku,
        long BasePrice,
        string ShortDescription,
        string Description,
        string PhotoCredit,
        FulfilmentType Type,
        int? Lead,
        ProductStatus Status,
        string[] Colors,
        string[] Sizes,
        bool ZeroStock = false);
}
