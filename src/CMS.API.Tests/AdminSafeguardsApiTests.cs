using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Security;

namespace CMS.API.Tests;

/// <summary>
/// Audit S-16: nobody deletes their own account, and the last active Administrator can't be deleted,
/// deactivated or stripped of the Admin role. Seed: admin@ (the test caller) and helen@ are active Admins.
/// </summary>
public class AdminSafeguardsApiTests : IDisposable
{
    private readonly CmsApiFactory _factory = new();
    private readonly HttpClient _client;

    public AdminSafeguardsApiTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _client.Dispose();
        _factory.Dispose();
    }

    private static AppUserRequest Request(string userId, bool active, params string[] roles) =>
        new() { UserId = userId, UserName = userId, IsActive = active, RoleIds = [.. roles] };

    private async Task AssertConflict(HttpResponseMessage response, string message)
    {
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<Microsoft.AspNetCore.Mvc.ProblemDetails>();
        Assert.Equal(message, problem!.Title);
    }

    /// <summary>An Admin token whose user isn't a row in the table, so it can touch every real admin.</summary>
    private HttpClient OutsideAdmin()
    {
        var token = JwtTokenService.CreateToken(
            new AuthUser { UserId = "outside@example.com", UserName = "Outside", RoleIds = ["Admin"] },
            FakeSysConfigRepository.TestSymmetricSecurityKey, DateTime.UtcNow);
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private async Task DemoteHelen() =>
        Assert.Equal(HttpStatusCode.NoContent, (await _client.PutAsJsonAsync("/api/appUsers", Request("helen@example.com", true, "User"))).StatusCode);

    [Fact]
    public async Task DeleteOwnAccount_Is409()
    {
        await AssertConflict(await _client.DeleteAsync("/api/appUsers/admin@example.com"), AppUsersController.CannotDeleteSelfMessage);
        Assert.Equal(HttpStatusCode.OK, (await _client.GetAsync("/api/appUsers/admin@example.com")).StatusCode);
    }

    [Fact]
    public async Task DeleteOwnAccount_IgnoresCase()
    {
        await AssertConflict(await _client.DeleteAsync("/api/appUsers/ADMIN@example.com"), AppUsersController.CannotDeleteSelfMessage);
    }

    [Fact]
    public async Task DeleteAnotherAdmin_WhileOthersRemain_Succeeds()
    {
        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync("/api/appUsers/helen@example.com")).StatusCode);
    }

    [Fact]
    public async Task DeleteTheLastActiveAdmin_Is409()
    {
        await DemoteHelen();
        using var outside = OutsideAdmin();

        await AssertConflict(await outside.DeleteAsync("/api/appUsers/admin@example.com"), AppUsersController.LastAdminMessage);
        Assert.Equal(HttpStatusCode.OK, (await outside.GetAsync("/api/appUsers/admin@example.com")).StatusCode);
    }

    [Fact]
    public async Task DemoteAnAdmin_WhileOthersRemain_Succeeds()
    {
        await DemoteHelen();
        var helen = await _client.GetFromJsonAsync<AppUser>("/api/appUsers/helen@example.com");
        Assert.DoesNotContain(helen!.Roles, r => r.RoleId == "Admin");
    }

    [Fact]
    public async Task RemovingAdminRoleFromTheLastAdmin_Is409()
    {
        await DemoteHelen();

        await AssertConflict(await _client.PutAsJsonAsync("/api/appUsers", Request("admin@example.com", true, "User")), AppUsersController.LastAdminMessage);
        var admin = await _client.GetFromJsonAsync<AppUser>("/api/appUsers/admin@example.com");
        Assert.Contains(admin!.Roles, r => r.RoleId == "Admin");
    }

    [Fact]
    public async Task DeactivatingTheLastAdmin_Is409()
    {
        await DemoteHelen();

        await AssertConflict(await _client.PutAsJsonAsync("/api/appUsers", Request("admin@example.com", false, "Admin")), AppUsersController.LastAdminMessage);
        var admin = await _client.GetFromJsonAsync<AppUser>("/api/appUsers/admin@example.com");
        Assert.True(admin!.IsActive);
    }

    [Fact]
    public async Task DeactivatingAnAdmin_WhileOthersRemain_Succeeds()
    {
        Assert.Equal(HttpStatusCode.NoContent,
            (await _client.PutAsJsonAsync("/api/appUsers", Request("helen@example.com", false, "Admin"))).StatusCode);
    }

    [Fact]
    public async Task InactiveAdmin_DoesNotCountAsRemaining()
    {
        // helen goes inactive, so admin@ is now the only ACTIVE admin.
        await _client.PutAsJsonAsync("/api/appUsers", Request("helen@example.com", false, "Admin"));

        await AssertConflict(await _client.PutAsJsonAsync("/api/appUsers", Request("admin@example.com", true, "User")), AppUsersController.LastAdminMessage);
    }

    [Fact]
    public async Task EditingTheLastAdmin_KeepingItActiveAdmin_Succeeds()
    {
        await DemoteHelen();
        var request = Request("admin@example.com", true, "Admin");
        request.UserName = "Renamed";

        Assert.Equal(HttpStatusCode.NoContent, (await _client.PutAsJsonAsync("/api/appUsers", request)).StatusCode);
    }

    [Fact]
    public async Task NonAdminUsers_AreNotAffected()
    {
        // jenny@ is inactive with no roles: delete and edit are unrestricted by the admin rule.
        Assert.Equal(HttpStatusCode.NoContent,
            (await _client.PutAsJsonAsync("/api/appUsers", Request("jenny_tsao@example.com", true, "User"))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync("/api/appUsers/jenny_tsao@example.com")).StatusCode);
    }
}
