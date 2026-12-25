using Storefront.Application.Contracts;

namespace Storefront.Application.Seeding;

/// <summary>What <see cref="DemoImageUploader"/> did: files stored, and the keys whose file is not in the folder.</summary>
public sealed record DemoImageUploadResult(int Uploaded, IReadOnlyList<string> Missing);

/// <summary>
/// Stores the photos of the demo catalog under the keys that <see cref="DemoDataSeeder"/> writes in the database.
/// The file of a key is the same relative path under the folder (assets/demo-images in the repository). A key that
/// already has a file is overwritten, so running it again is safe.
/// </summary>
public sealed class DemoImageUploader(IImageStorage storage)
{
    private const string ContentType = "image/jpeg";

    public async Task<DemoImageUploadResult> UploadAsync(
        string? environmentName, string folder, CancellationToken cancellationToken)
    {
        SeedEnvironments.EnsureAllowed(environmentName);
        if (!Directory.Exists(folder))
        {
            throw new SeedRefusedException(
                $"The folder of the demo images '{Path.GetFullPath(folder)}' does not exist. "
                + "Run the command from the root of the repository or give the folder in --DemoImages:Folder.");
        }

        var uploaded = 0;
        var missing = new List<string>();
        foreach (var product in DemoCatalog.Build().Products)
        {
            for (var n = 1; n <= DemoCatalog.ImagesPerProduct; n++)
            {
                var key = DemoCatalog.ImageKey(product.CategorySlug, product.Slug, n);
                var path = Path.Combine(folder, Path.Combine(key.Split('/')[1..]));
                if (!File.Exists(path))
                {
                    missing.Add(key);
                    continue;
                }

                await using var file = File.OpenRead(path);
                await storage.SaveAsync(key, file, ContentType, cancellationToken);
                uploaded++;
            }
        }

        return new DemoImageUploadResult(uploaded, missing);
    }
}
