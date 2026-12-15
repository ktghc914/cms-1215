using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>In-memory ISysConfigRepository; set <see cref="DefaultPassword"/> to null to simulate a missing config.</summary>
public class FakeSysConfigRepository : ISysConfigRepository
{
    public const string TestDefaultPassword = "Test#Default1";

    public string? DefaultPassword { get; set; } = TestDefaultPassword;

    public Task<string?> GetDefaultPasswordAsync() => Task.FromResult(DefaultPassword);
}
