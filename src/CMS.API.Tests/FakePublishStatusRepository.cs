using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>In-memory IPublishStatusRepository so API tests don't need SQL Server.</summary>
public class FakePublishStatusRepository : IPublishStatusRepository
{
    private readonly List<PublishStatus> _rows =
    [
        new() { Pkid = 1, Description = "草稿", IsDraft = true },
        new() { Pkid = 2, Description = "上架中", IsPublished = true, CourseCount = 5, Promotion2Count = 1 },
        new() { Pkid = 3, Description = "已下架", IsDiscontinued = true },
    ];

    private readonly object _lock = new();

    public Task<IEnumerable<PublishStatus>> GetAllAsync()
    {
        lock (_lock) return Task.FromResult<IEnumerable<PublishStatus>>(_rows.OrderBy(r => r.Pkid).Select(Clone).ToList());
    }

    public Task<IEnumerable<PublishStatus>> QueryAsync(PublishStatusQuery query)
    {
        lock (_lock)
        {
            IEnumerable<PublishStatus> q = _rows;
            if (!string.IsNullOrWhiteSpace(query.Keyword))
                q = q.Where(r => r.Description.Contains(query.Keyword.Trim(), StringComparison.OrdinalIgnoreCase));
            if (query.IsDraft.HasValue) q = q.Where(r => r.IsDraft == query.IsDraft);
            if (query.IsPublished.HasValue) q = q.Where(r => r.IsPublished == query.IsPublished);
            if (query.IsDiscontinued.HasValue) q = q.Where(r => r.IsDiscontinued == query.IsDiscontinued);
            return Task.FromResult<IEnumerable<PublishStatus>>(q.OrderBy(r => r.Pkid).Select(Clone).ToList());
        }
    }

    public Task<PublishStatus?> GetByIdAsync(byte pkid)
    {
        lock (_lock) return Task.FromResult(Find(pkid) is { } r ? Clone(r) : null);
    }

    public Task<bool> ExistsAsync(byte pkid)
    {
        lock (_lock) return Task.FromResult(Find(pkid) is not null);
    }

    public Task<PublishStatus> CreateAsync(PublishStatusRequest request)
    {
        lock (_lock)
        {
            var row = new PublishStatus
            {
                Pkid = request.Pkid, Description = request.Description, IsDraft = request.IsDraft ?? false,
                IsPublished = request.IsPublished ?? false, IsDiscontinued = request.IsDiscontinued ?? false,
            };
            _rows.Add(row);
            return Task.FromResult(Clone(row));
        }
    }

    public Task<bool> UpdateAsync(PublishStatusRequest request)
    {
        lock (_lock)
        {
            var existing = Find(request.Pkid);
            if (existing is null) return Task.FromResult(false);
            existing.Description = request.Description;
            existing.IsDraft = request.IsDraft ?? false;
            existing.IsPublished = request.IsPublished ?? false;
            existing.IsDiscontinued = request.IsDiscontinued ?? false;
            return Task.FromResult(true);
        }
    }

    public Task<bool> DeleteAsync(byte pkid)
    {
        lock (_lock) return Task.FromResult(_rows.RemoveAll(r => r.Pkid == pkid) > 0);
    }

    public IEnumerable<PublishStatusLookup> Lookups()
    {
        lock (_lock) return _rows.OrderBy(r => r.Pkid)
            .Select(r => new PublishStatusLookup { Pkid = r.Pkid, Description = r.Description }).ToList();
    }

    private PublishStatus? Find(byte pkid) => _rows.FirstOrDefault(r => r.Pkid == pkid);

    private static PublishStatus Clone(PublishStatus r) => new()
    {
        Pkid = r.Pkid, Description = r.Description, IsDraft = r.IsDraft, IsPublished = r.IsPublished,
        IsDiscontinued = r.IsDiscontinued, CourseCount = r.CourseCount, Promotion2Count = r.Promotion2Count,
    };
}
