using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace CMS.API.Tests;

/// <summary>Hosts the real API pipeline with in-memory repositories.</summary>
public class CmsApiFactory : WebApplicationFactory<Program>
{
    public FakeAppRoleRepository AppRoles { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IAppRoleRepository>();
            services.AddSingleton<IAppRoleRepository>(AppRoles);

            services.RemoveAll<ILookupRepository>();
            services.AddSingleton<ILookupRepository, FakeLookupRepository>();
        });
    }

    private class FakeLookupRepository : ILookupRepository
    {
        public Task<IEnumerable<AppUserLookup>> GetAppUsersAsync() =>
            Task.FromResult<IEnumerable<AppUserLookup>>(FakeAppRoleRepository.Users);
    }
}
