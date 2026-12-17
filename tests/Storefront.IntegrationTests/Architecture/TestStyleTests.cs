using System.Text.RegularExpressions;

namespace Storefront.IntegrationTests.Architecture;

/// <summary>
/// The component tests click and type with userEvent (TW10) and find elements by role and label (TW9). The old tests
/// still use fireEvent and querySelector (D28, D42), so the counts are held at a ceiling: a new call fails the test, and
/// a count below the ceiling fails it too, so that the ceiling is lowered in the change that pays the debt. The shared
/// helpers in each app's testing folder are counted too, so a call cannot leave the count by moving into a helper.
/// </summary>
public sealed partial class TestStyleTests
{
    // Task 39a, 2026-12-16: 171 and 19. Task 39f lowered them part by part (with the testing folders counted from 39f-3)
    // to 6 and 14: what is left are events userEvent cannot send (a file that does not load, a colour picker, Esc on a
    // dialog in jsdom) and
    // elements without a role, each with a comment. Lower these in the change that removes calls.
    private const int FireEventCeiling = 6;
    private const int QuerySelectorCeiling = 14;

    [Fact]
    public void FireEventCalls_DoNotGrow() =>
        AssertAtCeiling(Count(FireEventCall(), _ => true), FireEventCeiling, "fireEvent", "userEvent (TW10)");

    [Fact]
    public void QuerySelectorCalls_DoNotGrow() =>
        AssertAtCeiling(Count(QuerySelectorCall(), IsInTheBody), QuerySelectorCeiling, "querySelector", "a role or a label (TW9)");

    [Fact]
    public void TheCheck_FindsTheComponentTests()
    {
        // Guards the tests above: a wrong folder or pattern would make them pass with nothing to count.
        Assert.NotEmpty(TestFiles());
        Assert.True(Count(FireEventCall(), _ => true).Values.Sum() > 0);
    }

    // <head> has no roles: its meta tags, canonical link and JSON-LD can only be found with a selector.
    private static bool IsInTheBody(string line) =>
        !line.Contains("document.head.", StringComparison.Ordinal)
        && !line.Contains("application/ld+json", StringComparison.Ordinal);

    private static void AssertAtCeiling(Dictionary<string, int> counts, int ceiling, string what, string instead)
    {
        var total = counts.Values.Sum();
        var files = string.Join(", ", counts.OrderByDescending(pair => pair.Value).Select(pair => $"{pair.Key} {pair.Value}"));

        Assert.True(total <= ceiling, $"{what} is called {total} times, more than the ceiling {ceiling}. Use {instead}. Files: {files}");
        Assert.True(total >= ceiling, $"{what} is called {total} times, fewer than the ceiling {ceiling}. Lower the ceiling to {total} in {nameof(TestStyleTests)}.");
    }

    private static Dictionary<string, int> Count(Regex call, Func<string, bool> counts) =>
        TestFiles()
            .Select(path => (Path: RepositoryFiles.Relative(path), Calls: File.ReadLines(path).Where(counts).Sum(line => call.Matches(line).Count)))
            .Where(file => file.Calls > 0)
            .ToDictionary(file => file.Path, file => file.Calls);

    private static List<string> TestFiles() =>
        RepositoryFiles.Find("src/web", "*.test.ts")
            .Concat(RepositoryFiles.Find("src/web", "*.test.tsx"))
            .Concat(RepositoryFiles.Find("src/web", "*.ts*").Where(path => RepositoryFiles.Relative(path).Contains("/src/testing/", StringComparison.Ordinal)))
            .Distinct()
            .ToList();

    // Both forms: fireEvent.click(...) and fireEvent(element, event).
    [GeneratedRegex(@"\bfireEvent(\.[a-zA-Z]+)?\s*\(")]
    private static partial Regex FireEventCall();

    [GeneratedRegex(@"\.querySelector(All)?\(")]
    private static partial Regex QuerySelectorCall();
}
