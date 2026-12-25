using Storefront.Application.Seeding;
using Storefront.Infrastructure;

namespace Storefront.Api.Commands;

/// <summary>
/// `Storefront.Api seed-images`: stores the photos of the demo catalog in the image storage and exits. The files are
/// read from assets/demo-images in the current folder or the nearest folder above it, or from the folder in
/// `--DemoImages:Folder=...`.
/// It needs the image storage settings, not the database.
/// </summary>
public static class SeedImagesCommand
{
    public const string Name = "seed-images";

    public const string DefaultFolder = "assets/demo-images";

    public static bool IsRequested(string[] args) =>
        args.Length > 0 && string.Equals(args[0], Name, StringComparison.OrdinalIgnoreCase);

    public static async Task<int> RunAsync(
        string[] args, TextWriter output, TextWriter error, CancellationToken cancellationToken)
    {
        var builder = WebApplication.CreateBuilder(args);
        builder.Logging.AddJsonConsole(options => options.IncludeScopes = true);
        builder.Services.AddInfrastructure(builder.Configuration);
        builder.Services.AddScoped<DemoImageUploader>();
        var folder = builder.Configuration["DemoImages:Folder"] ?? FindDefaultFolder();

        await using var app = builder.Build();
        await using var scope = app.Services.CreateAsyncScope();
        try
        {
            var uploader = scope.ServiceProvider.GetRequiredService<DemoImageUploader>();
            var result = await uploader.UploadAsync(app.Environment.EnvironmentName, folder, cancellationToken);
            await output.WriteLineAsync(
                $"Demo images stored in '{app.Environment.EnvironmentName}': {result.Uploaded} files, "
                + $"{result.Missing.Count} missing.");
            foreach (var key in result.Missing)
            {
                await error.WriteLineAsync($"Missing demo image: {key}");
            }

            return result.Missing.Count == 0 ? 0 : 1;
        }
        catch (SeedRefusedException exception)
        {
            await error.WriteLineAsync($"Seed images refused: {exception.Message}");
            return 1;
        }
    }

    // `dotnet run --project` starts in the folder of the project, not in the root of the repository, so the default
    // folder is looked for in the current folder and in each folder above it.
    private static string FindDefaultFolder()
    {
        for (var dir = new DirectoryInfo(Directory.GetCurrentDirectory()); dir is not null; dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, DefaultFolder);
            if (Directory.Exists(candidate))
            {
                return candidate;
            }
        }

        return DefaultFolder;
    }
}
