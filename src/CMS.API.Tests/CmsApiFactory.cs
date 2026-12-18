using System.Net.Http.Headers;
using CMS.API.Models;
using CMS.API.Repositories;
using CMS.API.Security;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace CMS.API.Tests;

/// <summary>Hosts the real API pipeline with in-memory repositories.</summary>
public class CmsApiFactory : WebApplicationFactory<Program>
{
    public FakeAppRoleRepository AppRoles { get; }
    public FakeAppUserRepository AppUsers { get; } = new();
    public FakeSysConfigRepository SysConfig { get; } = new();
    public FakeAuthRepository Auth { get; } = new();
    public FakePublishStatusRepository PublishStatuses { get; } = new();
    public FakePartnerRepository Partners { get; } = new();
    public FakeCourseGroupRepository CourseGroups { get; } = new();
    public FakeCourseRepository Courses { get; } = new();
    public FakeFeaturedPromoItemRepository FeaturedPromoItems { get; } = new();
    public FakeRowAuditRepository RowAudits { get; } = new();
    public FakeMenuRepository Menus { get; } = new();
    public FakeMenuGroupRepository MenuGroups { get; } = new();
    public FakeMenuItemRepository MenuItems { get; }
    public FakeMenuAuthorizationRepository MenuAuthorization { get; }
    public FakeTokenUsageRepository TokenUsage { get; } = new();

    /// <summary>The shared key the factory configures as <c>TokenReport:ApiKey</c>.</summary>
    public const string TokenReportApiKey = "test-token-report-key";

    public CmsApiFactory()
    {
        // AppRole and menu authorization share the menu fake's grants (MenuItemCount, delete, /api/menu/mine).
        AppRoles = new FakeAppRoleRepository(Menus);
        MenuAuthorization = new FakeMenuAuthorizationRepository(AppRoles, Menus);
        MenuItems = new FakeMenuItemRepository(Menus);
    }

    /// <summary>The user every <see cref="WebApplicationFactory{T}.CreateClient()"/> client is signed in as.</summary>
    public static readonly AuthUser TestUser = new()
    {
        UserId = "admin@example.com",
        UserName = "Admin User",
        RoleIds = ["Admin", "User"],   // matches the fake auth repository, which the session check compares against
    };

    /// <summary>A token for <see cref="TestUser"/> signed with the current fake signing key.</summary>
    public string CreateToken(DateTime? utcNow = null) =>
        JwtTokenService.CreateToken(TestUser, SysConfig.SymmetricSecurityKey!, utcNow ?? DateTime.UtcNow);

    /// <summary>A token for another signed-in user; the user is added to the fake auth repository (active, with these roles) if it is not there.</summary>
    public string TokenFor(AuthUser user)
    {
        Auth.EnsureUser(user);
        return JwtTokenService.CreateToken(user, SysConfig.SymmetricSecurityKey!, DateTime.UtcNow);
    }

    /// <summary>Clients are authenticated by default, so the CRUD tests exercise the protected API.</summary>
    protected override void ConfigureClient(HttpClient client)
    {
        base.ConfigureClient(client);
        // Tests that break the signing key on purpose get no default token.
        if (JwtTokenService.IsUsableKey(SysConfig.SymmetricSecurityKey))
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", CreateToken());
    }

    /// <summary>A client that sends no Authorization header.</summary>
    public HttpClient CreateAnonymousClient()
    {
        var client = CreateClient();
        client.DefaultRequestHeaders.Authorization = null;
        return client;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(
            new Dictionary<string, string?> { ["TokenReport:ApiKey"] = TokenReportApiKey }));
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<ITokenUsageRepository>();
            services.AddSingleton<ITokenUsageRepository>(TokenUsage);

            services.RemoveAll<IAppRoleRepository>();
            services.AddSingleton<IAppRoleRepository>(AppRoles);

            services.RemoveAll<IAppUserRepository>();
            services.AddSingleton<IAppUserRepository>(AppUsers);

            services.RemoveAll<ISysConfigRepository>();
            services.AddSingleton<ISysConfigRepository>(SysConfig);

            services.RemoveAll<IAuthRepository>();
            services.AddSingleton<IAuthRepository>(Auth);

            services.RemoveAll<IPublishStatusRepository>();
            services.AddSingleton<IPublishStatusRepository>(PublishStatuses);

            services.RemoveAll<IPartnerRepository>();
            services.AddSingleton<IPartnerRepository>(Partners);

            services.RemoveAll<ICourseGroupRepository>();
            services.AddSingleton<ICourseGroupRepository>(CourseGroups);

            services.RemoveAll<ICourseRepository>();
            services.AddSingleton<ICourseRepository>(Courses);

            services.RemoveAll<IFeaturedPromoItemRepository>();
            services.AddSingleton<IFeaturedPromoItemRepository>(FeaturedPromoItems);

            services.RemoveAll<IRowAuditRepository>();
            services.AddSingleton<IRowAuditRepository>(RowAudits);

            services.RemoveAll<IMenuRepository>();
            services.AddSingleton<IMenuRepository>(Menus);

            services.RemoveAll<IMenuGroupRepository>();
            services.AddSingleton<IMenuGroupRepository>(MenuGroups);

            services.RemoveAll<IMenuItemRepository>();
            services.AddSingleton<IMenuItemRepository>(MenuItems);

            services.RemoveAll<IMenuAuthorizationRepository>();
            services.AddSingleton<IMenuAuthorizationRepository>(MenuAuthorization);

            services.RemoveAll<ILookupRepository>();
            services.AddSingleton<ILookupRepository>(
                new FakeLookupRepository(PublishStatuses, Partners, CourseGroups));
        });
    }

    private class FakeLookupRepository(
        FakePublishStatusRepository publishStatuses,
        FakePartnerRepository partners,
        FakeCourseGroupRepository courseGroups) : ILookupRepository
    {
        public Task<IEnumerable<AppUserLookup>> GetAppUsersAsync() =>
            Task.FromResult<IEnumerable<AppUserLookup>>(FakeAppRoleRepository.Users);

        public Task<IEnumerable<AppRoleLookup>> GetAppRolesAsync() =>
            Task.FromResult<IEnumerable<AppRoleLookup>>(
                FakeAppUserRepository.Roles.OrderBy(r => r.RoleName, StringComparer.Ordinal).ToList());

        public Task<IEnumerable<PublishStatusLookup>> GetPublishStatusesAsync() =>
            Task.FromResult(publishStatuses.Lookups());

        public Task<IEnumerable<PartnerLookup>> GetPartnersAsync() =>
            Task.FromResult(partners.Lookups());

        public Task<IEnumerable<CourseGroupLookup>> GetCourseGroupsAsync() =>
            Task.FromResult(courseGroups.Lookups());

        public Task<IEnumerable<CertificationLookup>> GetCertificationsAsync() =>
            Task.FromResult<IEnumerable<CertificationLookup>>(
                FakeCourseRepository.Certifications.OrderBy(c => c.Title, StringComparer.Ordinal).ToList());

        public Task<IEnumerable<JobCategoryLookup>> GetJobCategoriesAsync() =>
            Task.FromResult<IEnumerable<JobCategoryLookup>>(
                FakeCourseRepository.JobCategories.OrderBy(j => j.Description, StringComparer.Ordinal).ToList());

        public Task<IEnumerable<TrainingCenterLookup>> GetTrainingCentersAsync() =>
            Task.FromResult<IEnumerable<TrainingCenterLookup>>(FakeFeaturedPromoItemRepository.TrainingCenters);

        public Task<IEnumerable<PromotionLookup>> SearchPromotionsAsync(string keyword, int take) =>
            Task.FromResult(FakeFeaturedPromoItemRepository.SearchPromotions(keyword, take));

        public Task<PromotionLookup?> GetPromotionByCodeAsync(string promoCode) =>
            Task.FromResult(FakeFeaturedPromoItemRepository.PromotionByCode(promoCode));

        public Task<IEnumerable<MenuGroupLookup>> GetMenuGroupsAsync() =>
            Task.FromResult<IEnumerable<MenuGroupLookup>>(FakeMenuItemRepository.Groups);
    }
}
