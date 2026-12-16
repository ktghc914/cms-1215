using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>In-memory ISysConfigRepository; set a property to null to simulate a missing config.</summary>
public class FakeSysConfigRepository : ISysConfigRepository
{
    public const string TestDefaultPassword = "Test#Default1";
    public const string TestSymmetricSecurityKey = "test-signing-key-0123456789abcdef";   // 33 bytes ≥ HS256 minimum

    public string? DefaultPassword { get; set; } = TestDefaultPassword;
    public string? SymmetricSecurityKey { get; set; } = TestSymmetricSecurityKey;

    public Task<string?> GetDefaultPasswordAsync() => Task.FromResult(DefaultPassword);
    public Task<string?> GetSymmetricSecurityKeyAsync() => Task.FromResult(SymmetricSecurityKey);
}
