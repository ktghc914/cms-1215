using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Errors;
using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;

namespace CMS.API.Tests;

/// <summary>
/// Global exception handling: an exception escaping a controller / repository becomes one generic 500
/// (logged in full server-side), while the deliberate 400 / 401 / 403 responses stay as they were.
/// </summary>
public class ExceptionHandlingApiTests : IDisposable
{
    private const string Base = "/api/publishStatuses";

    /// <summary>Looks like what a failing Dapper / SqlClient call would carry — none of it may reach the client.</summary>
    private const string SecretSql = "SELECT pkid, Description FROM dbo.PublishStatus WHERE pkid = @Pkid";
    private const string SecretConnection = @"Server=.\SQLEXPRESS;Database=CMS;Trusted_Connection=True";

    private readonly CmsApiFactory _factory = new();
    private readonly CapturingLoggerProvider _logs = new();
    private readonly Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> _throwing;
    private readonly HttpClient _client;

    public ExceptionHandlingApiTests()
    {
        // Same app, but every PublishStatus repository call throws.
        _throwing = _factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IPublishStatusRepository>();
                services.AddSingleton<IPublishStatusRepository, ThrowingPublishStatusRepository>();
            });
            builder.ConfigureServices(services => services.AddSingleton<ILoggerProvider>(_logs));
        });
        _client = _throwing.CreateClient();
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", _factory.CreateToken());
    }

    public void Dispose()
    {
        _client.Dispose();
        _throwing.Dispose();
        _factory.Dispose();
    }

    // ---- unexpected exception -> generic 500 ----

    [Theory]
    [InlineData("GET", Base)]
    [InlineData("GET", Base + "/1")]
    [InlineData("DELETE", Base + "/1")]
    public async Task RepositoryThrows_Returns500WithGenericProblemOnly(string method, string url)
    {
        var response = await _client.SendAsync(new HttpRequestMessage(new HttpMethod(method), url));
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);

        var problem = System.Text.Json.JsonSerializer.Deserialize<ProblemDetails>(body,
            new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web))!;
        Assert.Equal(500, problem.Status);
        Assert.Equal(UnhandledExceptionHandler.GenericTitle, problem.Title);
        Assert.Null(problem.Detail);

        // No exception text, stack trace, SQL or connection details.
        Assert.DoesNotContain("PublishStatus WHERE", body);
        Assert.DoesNotContain("SELECT", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("SQLEXPRESS", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Trusted_Connection", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("InvalidOperationException", body);
        Assert.DoesNotContain("ThrowingPublishStatusRepository", body);
        Assert.DoesNotContain(" at ", body);
    }

    [Fact]
    public async Task RepositoryThrows_LogsFullExceptionServerSide()
    {
        await _client.GetAsync(Base);

        var entry = Assert.Single(_logs.Entries, e => e.Category == typeof(UnhandledExceptionHandler).FullName);
        Assert.Equal(LogLevel.Error, entry.Level);
        Assert.Contains("GET", entry.Message);
        Assert.Contains(Base, entry.Message, StringComparison.OrdinalIgnoreCase);
        var exception = Assert.IsType<InvalidOperationException>(entry.Exception);
        Assert.Contains(SecretSql, exception.Message);
        Assert.False(string.IsNullOrEmpty(exception.StackTrace));
    }

    [Fact]
    public async Task RepositoryThrows_500StillCarriesCorsHeaders()
    {
        // Without CORS headers the browser hides the 500 and the UI only sees "cannot connect".
        var request = new HttpRequestMessage(HttpMethod.Get, Base);
        request.Headers.Add("Origin", "http://localhost:4200");

        var response = await _client.SendAsync(request);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("http://localhost:4200", response.Headers.GetValues("Access-Control-Allow-Origin").Single());
    }

    [Fact]
    public async Task OtherEndpoints_StillWork()
    {
        var response = await _client.GetAsync("/api/appRoles");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // ---- deliberate responses are unchanged ----

    [Fact]
    public async Task NoToken_Still401WithBearerChallenge()
    {
        using var client = _throwing.CreateClient();
        client.DefaultRequestHeaders.Authorization = null;

        var response = await client.GetAsync(Base);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Contains(response.Headers.WwwAuthenticate, h => h.Scheme == "Bearer");
        Assert.Empty(await response.Content.ReadAsStringAsync());
        Assert.DoesNotContain(_logs.Entries, e => e.Category == typeof(UnhandledExceptionHandler).FullName);
    }

    [Fact]
    public async Task NonAdmin_Still403()
    {
        using var client = _throwing.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            JwtTokenService.CreateToken(new AuthUser { UserId = "user@example.com", UserName = "User", RoleIds = ["User"] },
                FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow));

        var response = await client.PostAsJsonAsync("/api/Auth/reset-password", new ResetPasswordRequest { UserId = "x" });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.DoesNotContain(_logs.Entries, e => e.Category == typeof(UnhandledExceptionHandler).FullName);
    }

    [Fact]
    public async Task InvalidModel_Still400ValidationProblemWithFieldErrors()
    {
        // [ApiController] validation runs before the action, so the throwing repository is never called.
        var response = await _client.PostAsJsonAsync(Base, new PublishStatusRequest { Pkid = 9, Description = "" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal(400, problem!.Status);
        Assert.NotEqual(UnhandledExceptionHandler.GenericTitle, problem.Title);
        Assert.Contains("Description", problem.Errors.Keys);
    }

    [Fact]
    public async Task ChangePassword_PolicyFailure_Still400WithBilingualTitle()
    {
        var response = await _client.PostAsJsonAsync("/api/Auth/change-password",
            new { currentPassword = "whatever", newPassword = "short", confirmNewPassword = "short" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.NotEqual(UnhandledExceptionHandler.GenericTitle, problem!.Title);
        Assert.NotEmpty(problem.Errors);
    }

    // ---- helpers ----

    private sealed class ThrowingPublishStatusRepository : IPublishStatusRepository
    {
        private static Exception Boom() => new InvalidOperationException(
            $"Simulated database failure running '{SecretSql}' on '{SecretConnection}'.");

        public Task<IEnumerable<PublishStatus>> GetAllAsync() => throw Boom();
        public Task<IEnumerable<PublishStatus>> QueryAsync(PublishStatusQuery query) => throw Boom();
        public Task<PublishStatus?> GetByIdAsync(byte pkid) => throw Boom();
        public Task<bool> ExistsAsync(byte pkid) => throw Boom();
        public Task<PublishStatus> CreateAsync(PublishStatusRequest request) => throw Boom();
        public Task<bool> UpdateAsync(PublishStatusRequest request) => throw Boom();
        public Task<bool> DeleteAsync(byte pkid) => throw Boom();
    }

    private sealed record LogEntry(string Category, LogLevel Level, string Message, Exception? Exception);

    private sealed class CapturingLoggerProvider : ILoggerProvider
    {
        public ConcurrentQueue<LogEntry> Entries { get; } = new();

        public ILogger CreateLogger(string categoryName) => new CapturingLogger(categoryName, Entries);

        public void Dispose() { }

        private sealed class CapturingLogger(string category, ConcurrentQueue<LogEntry> entries) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
            public bool IsEnabled(LogLevel logLevel) => true;

            public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
                Func<TState, Exception?, string> formatter) =>
                entries.Enqueue(new LogEntry(category, logLevel, formatter(state, exception), exception));
        }
    }
}
