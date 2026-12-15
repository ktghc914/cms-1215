using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IPublishStatusRepository
{
    Task<IEnumerable<PublishStatus>> GetAllAsync();
    Task<IEnumerable<PublishStatus>> QueryAsync(PublishStatusQuery query);
    Task<PublishStatus?> GetByIdAsync(byte pkid);
    Task<bool> ExistsAsync(byte pkid);
    Task<PublishStatus> CreateAsync(PublishStatusRequest request);
    Task<bool> UpdateAsync(PublishStatusRequest request);
    Task<bool> DeleteAsync(byte pkid);
}
