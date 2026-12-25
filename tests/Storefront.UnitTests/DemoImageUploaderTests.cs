using Storefront.Application.Seeding;

namespace Storefront.UnitTests;

public sealed class DemoImageUploaderTests : IDisposable
{
    private readonly string _folder = Path.Combine(Path.GetTempPath(), "demo-images-" + Guid.NewGuid().ToString("N"));
    private readonly FakeImageStorage _storage = new();

    public DemoImageUploaderTests() => Directory.CreateDirectory(_folder);

    public void Dispose() => Directory.Delete(_folder, recursive: true);

    private static IEnumerable<string> AllKeys() =>
        DemoCatalog.Build().Products.SelectMany(p => Enumerable.Range(1, DemoCatalog.ImagesPerProduct)
            .Select(n => DemoCatalog.ImageKey(p.CategorySlug, p.Slug, n)));

    private void WriteFile(string key, byte[] content)
    {
        var path = Path.Combine(_folder, Path.Combine(key.Split('/')[1..]));
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllBytes(path, content);
    }

    [Fact]
    public async Task Upload_StoresEveryFileUnderTheKeyTheSeederWrites()
    {
        foreach (var key in AllKeys())
        {
            WriteFile(key, [1, 2, 3]);
        }

        var result = await new DemoImageUploader(_storage).UploadAsync("Development", _folder, default);

        Assert.Empty(result.Missing);
        Assert.Equal(AllKeys().Count(), result.Uploaded);
        Assert.Equal(AllKeys().Order(), _storage.Files.Keys.Order());
        Assert.All(_storage.Files.Values, f => Assert.Equal("image/jpeg", f.ContentType));
    }

    [Fact]
    public async Task Upload_ReportsTheKeysWithoutAFile_AndStoresTheRest()
    {
        var keys = AllKeys().ToList();
        WriteFile(keys[0], [7, 7]);

        var result = await new DemoImageUploader(_storage).UploadAsync("Demo", _folder, default);

        Assert.Equal(1, result.Uploaded);
        Assert.Equal(keys.Skip(1), result.Missing);
        Assert.Equal(new byte[] { 7, 7 }, _storage.Files[keys[0]].Content);
    }

    [Fact]
    public async Task Upload_IsRefusedOutsideDevelopmentAndDemo_AndStoresNothing()
    {
        WriteFile(AllKeys().First(), [1]);

        await Assert.ThrowsAsync<SeedRefusedException>(
            () => new DemoImageUploader(_storage).UploadAsync("Production", _folder, default));

        Assert.Empty(_storage.Files);
    }

    [Fact]
    public async Task Upload_FromAFolderThatDoesNotExist_IsRefused()
    {
        await Assert.ThrowsAsync<SeedRefusedException>(() => new DemoImageUploader(_storage)
            .UploadAsync("Development", Path.Combine(_folder, "missing"), default));
    }

    [Fact]
    public void Repository_HasAPhotoForEveryImageOfTheDemoCatalog()
    {
        var root = new DirectoryInfo(AppContext.BaseDirectory);
        while (root is not null && !File.Exists(Path.Combine(root.FullName, "Storefront.slnx")))
        {
            root = root.Parent;
        }

        Assert.NotNull(root);
        var folder = Path.Combine(root.FullName, "assets", "demo-images");
        var missing = AllKeys().Where(key => !File.Exists(Path.Combine(folder, Path.Combine(key.Split('/')[1..]))));
        Assert.Empty(missing);
    }

    [Fact]
    public void ImageKey_IsWhereTheSeederAndTheRepositoryFolderMeet()
    {
        Assert.Equal("demo/figurines/owl-figurine-2.jpg", DemoCatalog.ImageKey("figurines", "owl-figurine", 2));
    }
}
