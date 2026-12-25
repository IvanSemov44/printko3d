using Storefront.Api.Commands;
using Storefront.Application.Seeding;

namespace Storefront.IntegrationTests.Storage;

[Collection(S3Collection.Name)]
public sealed class SeedImagesCommandTests(S3Fixture s3) : IDisposable
{
    private readonly string _folder = Path.Combine(Path.GetTempPath(), "seed-images-" + Guid.NewGuid().ToString("N"));

    public void Dispose()
    {
        if (Directory.Exists(_folder))
        {
            Directory.Delete(_folder, recursive: true);
        }
    }

    private static List<string> AllKeys() =>
        DemoCatalog.Build().Products.SelectMany(p => Enumerable.Range(1, DemoCatalog.ImagesPerProduct)
            .Select(n => DemoCatalog.ImageKey(p.CategorySlug, p.Slug, n))).ToList();

    private void WriteAllFiles()
    {
        foreach (var key in AllKeys())
        {
            var path = Path.Combine(_folder, Path.Combine(key.Split('/')[1..]));
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            File.WriteAllBytes(path, [0xFF, 0xD8, 0xFF, 0xE0, 1]);
        }
    }

    private async Task<(int ExitCode, string Output, string Error)> RunAsync(string environment)
    {
        var args = new List<string> { SeedImagesCommand.Name, $"--environment={environment}", $"--DemoImages:Folder={_folder}" };
        args.AddRange(s3.Settings().Select(setting => $"--{setting.Key}={setting.Value}"));
        using var output = new StringWriter();
        using var error = new StringWriter();
        var exitCode = await SeedImagesCommand.RunAsync([.. args], output, error, default);
        return (exitCode, output.ToString(), error.ToString());
    }

    [Fact]
    public async Task SeedImages_StoresEveryDemoImageUnderItsKey()
    {
        WriteAllFiles();

        var (exitCode, output, _) = await RunAsync("Development");

        Assert.Equal(0, exitCode);
        Assert.Contains($"{AllKeys().Count} files", output, StringComparison.Ordinal);
        Assert.Equal(AllKeys().Order(), await s3.KeysAsync("demo/"));
    }

    [Fact]
    public async Task SeedImages_OutsideDevelopmentAndDemo_IsRefused()
    {
        WriteAllFiles();

        var (exitCode, _, error) = await RunAsync("Production");

        Assert.Equal(1, exitCode);
        Assert.Contains("refused", error, StringComparison.OrdinalIgnoreCase);
    }
}
