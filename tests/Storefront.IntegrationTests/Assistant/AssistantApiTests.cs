using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Storefront.Application.Assistant;
using Storefront.Application.Carts;
using Storefront.Infrastructure.Assistant;
using Storefront.IntegrationTests.Auth;
using Storefront.IntegrationTests.Persistence;

namespace Storefront.IntegrationTests.Assistant;

[Collection(PostgresCollection.Name)]
public sealed class AssistantApiTests(PostgresFixture postgres)
{
    private const string Url = "/api/v1/assistant/messages";
    private const string CartCookieName = "__Host-printko-cart";
    private const string CustomerCookieName = "__Host-printko-customer";

    private static readonly object Question = new { messages = new[] { new { role = "Buyer", text = "Find a red vase" } } };

    private readonly CountingChatModel _model = new();
    private readonly WhoAsksTool _tool = new();

    public static TheoryData<string> WrongConversations => new()
    {
        """{}""",
        """{"messages":[]}""",
        """{"messages":[null]}""",
        """{"messages":[{"role":"Buyer","text":"Hello"},{"role":"Assistant","text":"Hi"}]}""",
        """{"messages":[{"role":"Buyer","text":""}]}""",
        """{"messages":[{"role":"Buyer","text":"   "}]}""",
        """{"messages":[{"role":"Buyer"}]}""",
        """{"messages":[{"text":"Hello"}]}""",
        """{"messages":[{"role":null,"text":"Hello"}]}""",
        """{"messages":[{"text":"Hi"},{"role":"Buyer","text":"Hello"}]}""",
        """{"messages":[{"role":"Tool","text":"{\"ok\":true}"},{"role":"Buyer","text":"Hello"}]}""",
        """{"messages":[{"role":5,"text":"Hello"},{"role":"Buyer","text":"Hello"}]}""",
        $$"""{"messages":[{"role":"Assistant","text":"{{new string('a', 1001)}}"},{"role":"Buyer","text":"Hello"}]}""",
        $$"""{"messages":[{"role":"Buyer","text":"{{new string('a', 1001)}}"}]}""",
        JsonSerializer.Serialize(new { messages = Enumerable.Repeat(new { role = "Buyer", text = "Hello" }, 101) }),
    };

    [Theory]
    [InlineData("""{"messages":[{"role":"Buyer","text":"Hello"}]}""")]
    [InlineData("""{"messages":"not a list"}""")]
    public async Task Send_WhenTheAssistantIsOff_Answers404WithoutCallingTheModel(string body)
    {
        await using var host = await CreateHostAsync(enabled: false);

        var response = await host.SendAsync(HttpMethod.Post, Url, Json(body));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(0, _model.Calls);
    }

    [Fact]
    public async Task Send_WithoutTheCsrfHeader_Answers403WithoutCallingTheModel()
    {
        await using var host = await CreateHostAsync();

        var response = await host.SendAsync(HttpMethod.Post, Url, Question, csrfHeader: false);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal("csrf.header_required", (await JsonOf(response)).GetProperty("code").GetString());
        Assert.Equal(0, _model.Calls);
    }

    [Fact]
    public async Task Send_AsAGuestWithoutACookie_AnswersAndSetsTheCookieOfANewEmptyCart()
    {
        await using var host = await CreateHostAsync();

        var response = await host.SendAsync(HttpMethod.Post, Url, Question);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("""{"caller":"Guest"}""", (await JsonOf(response)).GetProperty("text").GetString());
        var cookie = CookieNamed(response, CartCookieName);
        Assert.NotNull(cookie);
        var guest = Assert.IsType<AssistantCaller.Guest>(Assert.Single(_tool.Callers));
        Assert.Equal(cookie, $"{CartCookieName}={guest.CartToken}");
        await using var context = host.Database.CreateContext();
        var cart = await context.Carts.Include(c => c.Items).SingleAsync();
        Assert.Empty(cart.Items);
    }

    [Fact]
    public async Task Send_AsAGuestWithACookie_AnswersAsThatCartAndSetsNoNewCookie()
    {
        await using var host = await CreateHostAsync();
        var cookie = CookieNamed(await host.SendAsync(HttpMethod.Post, Url, Question), CartCookieName)!;

        var response = await host.SendAsync(HttpMethod.Post, Url, Question, cookie);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Null(CookieNamed(response, CartCookieName));
        Assert.Equal(2, _tool.Callers.Count);
        Assert.Equal(_tool.Callers[0], _tool.Callers[1]);
        await using var context = host.Database.CreateContext();
        Assert.Equal(1, await context.Carts.CountAsync());
    }

    [Fact]
    public async Task Send_AsASignedInBuyer_ReachesTheLoopAsTheAccount_AndCreatesNoCart()
    {
        await using var host = await CreateHostAsync();
        var session = await RegisterAndLoginAsync(host, "buyer@example.test");
        await using var context = host.Database.CreateContext();
        var customerId = await context.CustomerUsers.Where(u => u.Email == "buyer@example.test").Select(u => u.Id).SingleAsync();

        var response = await host.SendAsync(HttpMethod.Post, Url, Question, session);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("""{"caller":"Customer"}""", (await JsonOf(response)).GetProperty("text").GetString());
        Assert.Equal(new AssistantCaller.Customer(customerId), Assert.Single(_tool.Callers));
        Assert.Null(CookieNamed(response, CartCookieName));
        Assert.Equal(0, await context.Carts.CountAsync());
    }

    [Fact]
    public async Task Send_AnswersOnlyTheOutcomeTheTextAndWhatChanged_NeverTheTokens()
    {
        await using var host = await CreateHostAsync();

        var reply = await JsonOf(await host.SendAsync(HttpMethod.Post, Url, Question));

        Assert.Equal(["outcome", "text", "changed"], reply.EnumerateObject().Select(property => property.Name));
        Assert.Equal("Answered", reply.GetProperty("outcome").GetString());
        Assert.Empty(reply.GetProperty("changed").EnumerateArray());
    }

    [Theory]
    [MemberData(nameof(WrongConversations))]
    public async Task Send_WithAWrongConversation_Answers400WithoutCallingTheModel(string body)
    {
        await using var host = await CreateHostAsync();

        var response = await host.SendAsync(HttpMethod.Post, Url, Json(body));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("validation.failed", (await JsonOf(response)).GetProperty("code").GetString());
        Assert.Equal(0, _model.Calls);
    }

    [Fact]
    public async Task Send_AsAGuest_StopsAtTheLimitOfTheCart_WithoutCallingTheModel()
    {
        await using var host = await CreateHostAsync(guestPerHour: 2);
        var cookie = CookieNamed(await host.SendAsync(HttpMethod.Post, Url, Question), CartCookieName)!;
        await host.SendAsync(HttpMethod.Post, Url, Question, cookie);

        var lastAllowed = await host.SendAsync(HttpMethod.Post, Url, Question, cookie);
        var calls = _model.Calls;
        var refused = await host.SendAsync(HttpMethod.Post, Url, Question, cookie);

        Assert.Equal(HttpStatusCode.OK, lastAllowed.StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);
        Assert.True(refused.IsProblemJson());
        Assert.Equal(calls, _model.Calls);
    }

    [Fact]
    public async Task Send_WhenOneGuestReachedTheLimit_AnotherGuestStillGetsAnAnswer()
    {
        await using var host = await CreateHostAsync(guestPerHour: 2);
        var first = CookieNamed(await host.SendAsync(HttpMethod.Post, Url, Question), CartCookieName)!;
        var second = CookieNamed(await host.SendAsync(HttpMethod.Post, Url, Question), CartCookieName)!;
        await host.SendAsync(HttpMethod.Post, Url, Question, first);
        await host.SendAsync(HttpMethod.Post, Url, Question, first);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await host.SendAsync(HttpMethod.Post, Url, Question, first)).StatusCode);

        var response = await host.SendAsync(HttpMethod.Post, Url, Question, second);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Send_WithMadeUpCookies_CountsThemTogetherWithTheNewGuestLimit_AndARefusedOneCreatesNoCart()
    {
        await using var host = await CreateHostAsync(guestPerHour: 20, newGuestPerHour: 2);
        var responses = new List<HttpResponseMessage>();

        // Well-formed values that the server never made: each one would be a new count if made-up values were trusted.
        for (var attempt = 0; attempt < 3; attempt++)
        {
            responses.Add(await host.SendAsync(HttpMethod.Post, Url, Question, $"{CartCookieName}={CartToken.Create()}"));
        }

        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.TooManyRequests], responses.Select(r => r.StatusCode));
        Assert.Null(CookieNamed(responses[2], CartCookieName));
        await using var context = host.Database.CreateContext();
        Assert.Equal(2, await context.Carts.CountAsync());
    }

    [Fact]
    public async Task Send_AsASignedInBuyer_CountsByTheAccountWithItsOwnHigherLimit()
    {
        await using var host = await CreateHostAsync(guestPerHour: 1, newGuestPerHour: 1, customerPerHour: 3);
        var session = await RegisterAndLoginAsync(host, "buyer@example.test");
        Assert.Equal(HttpStatusCode.OK, (await host.SendAsync(HttpMethod.Post, Url, Question)).StatusCode);

        var statuses = new List<HttpStatusCode>();
        for (var attempt = 0; attempt < 4; attempt++)
        {
            statuses.Add((await host.SendAsync(HttpMethod.Post, Url, Question, session)).StatusCode);
        }

        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.TooManyRequests], statuses);
    }

    private Task<AuthApiHost> CreateHostAsync(
        bool enabled = true, int guestPerHour = 20, int newGuestPerHour = 300, int customerPerHour = 60) =>
        AuthApiHost.CreateAsync(
            postgres,
            createAdmin: false,
            configureServices: services =>
            {
                services.AddSingleton<IChatModel>(_model);
                services.AddSingleton<IAssistantTool>(_tool);
            },
            extraSettings: new Dictionary<string, string>
            {
                ["Assistant:Enabled"] = enabled ? "true" : "false",
                ["Assistant:GuestMessagesPerHour"] = guestPerHour.ToString(System.Globalization.CultureInfo.InvariantCulture),
                ["Assistant:NewGuestMessagesPerHour"] = newGuestPerHour.ToString(System.Globalization.CultureInfo.InvariantCulture),
                ["Assistant:CustomerMessagesPerHour"] = customerPerHour.ToString(System.Globalization.CultureInfo.InvariantCulture),
            });

    private static async Task<string> RegisterAndLoginAsync(AuthApiHost host, string email)
    {
        const string password = "a made-up buyer password";
        await host.SendAsync(HttpMethod.Post, "/api/v1/account/register", new { email, password, name = "Buyer" });
        var response = await host.SendAsync(HttpMethod.Post, "/api/v1/account/login", new { email, password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return CookieNamed(response, CustomerCookieName)!;
    }

    private static JsonElement Json(string text) => JsonDocument.Parse(text).RootElement.Clone();

    private static async Task<JsonElement> JsonOf(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>();

    private static string? CookieNamed(HttpResponseMessage response, string name) =>
        response.Headers.TryGetValues("Set-Cookie", out var values)
            ? values.FirstOrDefault(v => v.StartsWith(name + "=", StringComparison.Ordinal))?.Split(';')[0]
            : null;

    /// <summary>The test model of the API, counting its calls, so a refused request can be shown to cost nothing.</summary>
    private sealed class CountingChatModel : IChatModel
    {
        private readonly TestChatModel _inner = new();
        private int _calls;

        public int Calls => _calls;

        public Task<ChatModelReply> CompleteAsync(ChatModelRequest request, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref _calls);
            return _inner.CompleteAsync(request, cancellationToken);
        }
    }

    /// <summary>Keeps who asked and tells the model the kind of caller, so the answer shows it too.</summary>
    private sealed class WhoAsksTool : IAssistantTool
    {
        public List<AssistantCaller> Callers { get; } = [];

        public string Name => "who_asks";

        public string Description => "Says who asks.";

        public JsonElement InputSchema { get; } = JsonSerializer.SerializeToElement(new { type = "object" });

        public string? Changes => null;

        public bool IsAvailableTo(AssistantCaller caller) => true;

        public Task<object> ExecuteAsync(JsonElement input, AssistantCaller caller, CancellationToken cancellationToken)
        {
            Callers.Add(caller);
            return Task.FromResult<object>(new { Caller = caller.GetType().Name });
        }
    }
}
