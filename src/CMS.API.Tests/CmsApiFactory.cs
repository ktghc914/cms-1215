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
    public FakeAppUserRepository AppUsers { get; } = new();
    public FakeSysConfigRepository SysConfig { get; } = new();
    public FakePublishStatusRepository PublishStatuses { get; } = new();
    public FakePartnerRepository Partners { get; } = new();
    public FakeCourseGroupRepository CourseGroups { get; } = new();
    public FakeCourseRepository Courses { get; } = new();
    public FakeFeaturedPromoItemRepository FeaturedPromoItems { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IAppRoleRepository>();
            services.AddSingleton<IAppRoleRepository>(AppRoles);

            services.RemoveAll<IAppUserRepository>();
            services.AddSingleton<IAppUserRepository>(AppUsers);

            services.RemoveAll<ISysConfigRepository>();
            services.AddSingleton<ISysConfigRepository>(SysConfig);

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
    }
}
