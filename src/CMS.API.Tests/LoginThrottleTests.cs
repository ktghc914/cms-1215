using System.Net;
using System.Net.Http.Json;
using CMS.API.Security;

namespace CMS.API.Tests;

public class LoginThrottleTests : IDisposable
{
    private const string Url = "/api/Auth/login";
    private const string AdminId = "admin@example.com";

    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public LoginThrottleTests() => _client = _factory.CreateAnonymousClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    private Task<HttpResponseMessage> Login(string userId, string password) =>
        _client.PostAsJsonAsync(Url, new { userId, password });

    private async Task FailLogins(string userId, int times)
    {
        for (var i = 0; i < times; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await Login(userId, "wrong")).StatusCode);
    }

    // ---- endpoint ----

    [Fact]
    public async Task Login_AfterTooManyFailures_IsRefused_EvenWithTheRightPassword()
    {
        await FailLogins(AdminId, LoginThrottle.MaxFailuresPerAccount);

        var blocked = await Login(AdminId, FakeAuthRepository.Password);

        Assert.Equal(HttpStatusCode.TooManyRequests, blocked.StatusCode);
        Assert.True(blocked.Headers.TryGetValues("Retry-After", out var retry));
        Assert.True(int.Parse(retry!.Single()) > 0);
    }

    [Fact]
    public async Task Login_BelowTheLimit_StillSucceeds_AndClearsTheCount()
    {
        await FailLogins(AdminId, LoginThrottle.MaxFailuresPerAccount - 1);
        Assert.Equal(HttpStatusCode.OK, (await Login(AdminId, FakeAuthRepository.Password)).StatusCode);

        // The success reset the counter, so another run of failures below the limit is still allowed.
        await FailLogins(AdminId, LoginThrottle.MaxFailuresPerAccount - 1);
        Assert.Equal(HttpStatusCode.OK, (await Login(AdminId, FakeAuthRepository.Password)).StatusCode);
    }

    [Fact]
    public async Task Login_LockoutIsPerAccount_OtherAccountsStillSignIn()
    {
        await FailLogins(AdminId, LoginThrottle.MaxFailuresPerAccount);

        Assert.Equal(HttpStatusCode.OK, (await Login("noroles@example.com", FakeAuthRepository.Password)).StatusCode);
    }

    [Fact]
    public async Task Login_UnknownAccounts_AreCountedToo()
    {
        await FailLogins("nobody@example.com", LoginThrottle.MaxFailuresPerAccount);

        Assert.Equal(HttpStatusCode.TooManyRequests, (await Login("nobody@example.com", "wrong")).StatusCode);
    }

    [Fact]
    public async Task Login_ManyDifferentAccountsFromOneAddress_ArePausedAsAWhole()
    {
        for (var i = 0; i < LoginThrottle.MaxFailuresPerAddress; i++)
            await Login($"guess{i}@example.com", "wrong");

        Assert.Equal(HttpStatusCode.TooManyRequests, (await Login(AdminId, FakeAuthRepository.Password)).StatusCode);
    }

    // ---- the counter itself ----

    private sealed class MutableClock(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public void Throttle_LocksAtTheLimit_ThenReleasesAfterTheWindow()
    {
        var clock = new MutableClock(new DateTimeOffset(2026, 12, 18, 9, 0, 0, TimeSpan.Zero));
        var throttle = new LoginThrottle(clock);

        for (var i = 0; i < LoginThrottle.MaxFailuresPerAccount; i++)
        {
            Assert.Null(throttle.RetryAfter("u", "192.0.2.1"));
            throttle.RecordFailure("u", "192.0.2.1");
        }

        Assert.Equal(LoginThrottle.Window, throttle.RetryAfter("u", "192.0.2.1"));
        clock.Now += LoginThrottle.Window + TimeSpan.FromSeconds(1);
        Assert.Null(throttle.RetryAfter("u", "192.0.2.1"));
    }

    [Fact]
    public void Throttle_UserIdIsCaseInsensitive_AndAddressesAreSeparate()
    {
        var throttle = new LoginThrottle(new MutableClock(DateTimeOffset.UnixEpoch));

        for (var i = 0; i < LoginThrottle.MaxFailuresPerAccount; i++)
            throttle.RecordFailure(i % 2 == 0 ? "User" : "user", "192.0.2.1");

        Assert.NotNull(throttle.RetryAfter("USER", "192.0.2.1"));
        Assert.Null(throttle.RetryAfter("user", "192.0.2.2"));
    }

    [Fact]
    public void Throttle_FailuresOutsideTheWindow_DoNotAdd()
    {
        var clock = new MutableClock(DateTimeOffset.UnixEpoch);
        var throttle = new LoginThrottle(clock);

        for (var i = 0; i < LoginThrottle.MaxFailuresPerAccount - 1; i++) throttle.RecordFailure("u", "a");
        clock.Now += LoginThrottle.Window + TimeSpan.FromSeconds(1);
        throttle.RecordFailure("u", "a");

        Assert.Null(throttle.RetryAfter("u", "a"));
    }
}
