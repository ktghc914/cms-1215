using CMS.API.Data;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class LookupRepository(IDbConnectionFactory db) : ILookupRepository
{
    public async Task<IEnumerable<AppUserLookup>> GetAppUsersAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<AppUserLookup>(
            "SELECT UserId, UserName FROM dbo.AppUser ORDER BY UserName");
    }

    public async Task<IEnumerable<AppRoleLookup>> GetAppRolesAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<AppRoleLookup>(
            "SELECT RoleId, RoleName FROM dbo.AppRole ORDER BY RoleName, RoleId");
    }

    public async Task<IEnumerable<PublishStatusLookup>> GetPublishStatusesAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<PublishStatusLookup>(
            "SELECT pkid AS Pkid, Description FROM dbo.PublishStatus ORDER BY pkid");
    }

    public async Task<IEnumerable<PartnerLookup>> GetPartnersAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<PartnerLookup>(
            "SELECT pkid AS Pkid, Name FROM dbo.Partner ORDER BY DisplayOrder, Name");
    }

    public async Task<IEnumerable<CourseGroupLookup>> GetCourseGroupsAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<CourseGroupLookup>(
            "SELECT pkid AS Pkid, Description FROM dbo.CourseGroup ORDER BY Description, pkid");
    }

    public async Task<IEnumerable<CertificationLookup>> GetCertificationsAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<CertificationLookup>(
            "SELECT pkid AS Pkid, ISNULL(RTRIM(Title), '') AS Title FROM dbo.Certification ORDER BY Title, pkid");
    }

    public async Task<IEnumerable<JobCategoryLookup>> GetJobCategoriesAsync()
    {
        using var conn = db.CreateConnection();
        return await conn.QueryAsync<JobCategoryLookup>(
            "SELECT pkid AS Pkid, Description FROM dbo.JobCategory ORDER BY Description, pkid");
    }
}
