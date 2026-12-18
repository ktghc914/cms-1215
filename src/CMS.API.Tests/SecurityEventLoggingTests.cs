using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Models;
using CMS.API.Security;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace CMS.API.Tests;

/// <summary>Audit S-08: security events are logged, and no secret (password, hash, token) ever reaches a log line.</summary>
public class SecurityEventLoggingTests : IDisposable
{
    private sealed record Entry(EventId Id, LogLevel Level, string Message);

    private sealed class CaptureProvider : ILoggerProvider
    {
        public ConcurrentQueue<Entry> Entries { get; } = new();
        public ILogger CreateLogger(string categoryName) => new CaptureLogger(Entries);
        public void Dispose() { }

        private sealed class CaptureLogger(ConcurrentQueue<Entry> entries) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
            public bool IsEnabled(LogLevel logLevel) => true;
            public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
                entries.Enqueue(new Entry(eventId, logLevel, formatter(state, exception)));
        }
    }

    private readonly CaptureProvider _logs = new();
    private readonly CmsApiFactory _baseFactory = new();
    private readonly WebApplicationFactoryWrapper _wrapped;

    // A thin holder so the derived factory (with the capture provider) is disposed too.
    private sealed class WebApplicationFactoryWrapper(CmsApiFactory factory, CaptureProvider provider) : IDisposable
    {
        public Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> Factory { get; } =
            factory.WithWebHostBuilder(b => b.ConfigureServices(s => s.AddLogging(l => l.AddProvider(provider))));
        public void Dispose() => Factory.Dispose();
    }

    public SecurityEventLoggingTests() => _wrapped = new WebApplicationFactoryWrapper(_baseFactory, _logs);

    public void Dispose()
    {
        _wrapped.Dispose();
        _baseFactory.Dispose();
    }

    private HttpClient Anonymous()
    {
        var client = _wrapped.Factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = null;
        return client;
    }

    private HttpClient WithToken(string token)
    {
        var client = Anonymous();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private string Token(string userId, params string[] roles) =>
        JwtTokenService.CreateToken(new AuthUser { UserId = userId, UserName = userId, RoleIds = [.. roles] },
            FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow);

    private Entry[] Events(EventId id) => [.. _logs.Entries.Where(e => e.Id == id)];

    private void AssertNoSecrets(params string[] secrets)
    {
        foreach (var entry in _logs.Entries)
            foreach (var secret in secrets)
                Assert.DoesNotContain(secret, entry.Message);
    }

    [Fact]
    public async Task FailedLogin_IsLoggedWithoutThePassword()
    {
        using var client = Anonymous();
        await client.PostAsJsonAsync("/api/Auth/login", new { userId = "admin@example.com", password = "Wr0ng-Secret!" });

        var e = Assert.Single(Events(SecurityLog.LoginFailedId));
        Assert.Equal(LogLevel.Warning, e.Level);
        Assert.Contains("admin@example.com", e.Message);
        AssertNoSecrets("Wr0ng-Secret!", PasswordHasher.Sha256Hex("Wr0ng-Secret!"));
    }

    [Fact]
    public async Task FailedLogin_UserIdWithNewlines_CannotForgeALogLine()
    {
        using var client = Anonymous();
        await client.PostAsJsonAsync("/api/Auth/login", new { userId = "evil\r\nLogin succeeded for admin@example.com", password = "x" });

        var e = Assert.Single(Events(SecurityLog.LoginFailedId));
        Assert.DoesNotContain('\n', e.Message);
        Assert.DoesNotContain('\r', e.Message);
        Assert.Empty(Events(SecurityLog.LoginSucceededId));
    }

    [Fact]
    public async Task SuccessfulLogin_IsLoggedWithoutPasswordOrToken()
    {
        using var client = Anonymous();
        var response = await client.PostAsJsonAsync("/api/Auth/login", new { userId = "admin@example.com", password = FakeAuthRepository.Password });
        var body = await response.Content.ReadFromJsonAsync<LoginResponse>();

        var e = Assert.Single(Events(SecurityLog.LoginSucceededId));
        Assert.Equal(LogLevel.Information, e.Level);
        AssertNoSecrets(FakeAuthRepository.Password, body!.AccessToken);
    }

    [Fact]
    public async Task PasswordChange_AndRejection_AreLogged()
    {
        using var client = WithToken(Token("admin@example.com", "Admin"));
        await client.PostAsJsonAsync("/api/Auth/change-password",
            new ChangePasswordRequest { CurrentPassword = "Wr0ngPassword!", NewPassword = "N3w-Passw0rd!", ConfirmNewPassword = "N3w-Passw0rd!" });
        await client.PostAsJsonAsync("/api/Auth/change-password",
            new ChangePasswordRequest { CurrentPassword = FakeAuthRepository.Password, NewPassword = "N3w-Passw0rd!", ConfirmNewPassword = "N3w-Passw0rd!" });

        Assert.Single(Events(SecurityLog.PasswordChangeRejectedId));
        Assert.Single(Events(SecurityLog.PasswordChangedId));
        AssertNoSecrets("Wr0ngPassword!", "N3w-Passw0rd!", FakeAuthRepository.Password);
    }

    [Fact]
    public async Task PasswordReset_IsLoggedWithActorAndTarget_NotTheDefaultPassword()
    {
        using var client = WithToken(Token("admin@example.com", "Admin"));
        await client.PostAsJsonAsync("/api/Auth/reset-password", new ResetPasswordRequest { UserId = "default@example.com" });

        var e = Assert.Single(Events(SecurityLog.PasswordResetId));
        Assert.Contains("admin@example.com", e.Message);
        Assert.Contains("default@example.com", e.Message);
        AssertNoSecrets(FakeSysConfigRepository.TestDefaultPassword, PasswordHasher.Sha256Hex(FakeSysConfigRepository.TestDefaultPassword));
    }

    [Fact]
    public async Task MenuGrantDenial_IsLogged()
    {
        using var client = WithToken(Token("user@example.com", "User"));
        var response = await client.GetAsync("/api/publishStatuses");

        Assert.Equal(System.Net.HttpStatusCode.Forbidden, response.StatusCode);
        var e = Assert.Single(Events(SecurityLog.AccessDeniedId));
        Assert.Contains("user@example.com", e.Message);
        Assert.Contains("PublishStatus", e.Message);
    }

    [Fact]
    public void Clean_StripsControlCharactersAndCapsLength()
    {
        Assert.Equal("ab", SecurityLog.Clean("a\nb\r"));
        Assert.Equal("-", SecurityLog.Clean(null));
        Assert.Equal("-", SecurityLog.Clean("\n\r"));
        Assert.Equal(100, SecurityLog.Clean(new string('x', 500)).Length);
    }
}
