using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>In-memory ICourseGroupRepository so API tests don't need SQL Server.</summary>
public class FakeCourseGroupRepository : ICourseGroupRepository
{
    private readonly List<CourseGroup> _rows =
    [
        new() { Pkid = 15, Description = "ITIL系列認證", CourseCount = 21, PartnerCourseGroupCount = 1 },
        new() { Pkid = 38, Description = "網頁進階設計系列" },
        new() { Pkid = 52, Description = "數位手繪系列", PartnerCourseGroupCount = 2 },
        new() { Pkid = 31, Description = "專案管理實務應用系列", CourseCount = 22 },
        new() { Pkid = 70, Description = "100% 實作_工作坊" },
    ];

    private readonly object _lock = new();
    private short _nextPkid = 300;

    public Task<IEnumerable<CourseGroup>> GetAllAsync()
    {
        lock (_lock) return Task.FromResult<IEnumerable<CourseGroup>>(Ordered(_rows));
    }

    public Task<IEnumerable<CourseGroup>> QueryAsync(CourseGroupQuery query)
    {
        lock (_lock)
        {
            IEnumerable<CourseGroup> q = _rows;
            if (!string.IsNullOrWhiteSpace(query.Keyword))
            {
                var k = query.Keyword.Trim();
                q = q.Where(r => r.Description.Contains(k, StringComparison.OrdinalIgnoreCase));
            }
            return Task.FromResult<IEnumerable<CourseGroup>>(Ordered(q));
        }
    }

    public Task<CourseGroup?> GetByIdAsync(short pkid)
    {
        lock (_lock) return Task.FromResult(Find(pkid) is { } r ? Clone(r) : null);
    }

    public Task<CourseGroup> CreateAsync(CourseGroupRequest request)
    {
        lock (_lock)
        {
            var row = new CourseGroup { Pkid = _nextPkid++, Description = request.Description };
            _rows.Add(row);
            return Task.FromResult(Clone(row));
        }
    }

    public Task<bool> UpdateAsync(CourseGroupRequest request)
    {
        lock (_lock)
        {
            var existing = Find(request.Pkid ?? 0);
            if (existing is null) return Task.FromResult(false);
            existing.Description = request.Description;
            return Task.FromResult(true);
        }
    }

    public Task<bool> DeleteAsync(short pkid)
    {
        lock (_lock) return Task.FromResult(_rows.RemoveAll(r => r.Pkid == pkid) > 0);
    }

    public IEnumerable<CourseGroupLookup> Lookups()
    {
        lock (_lock) return _rows.OrderBy(r => r.Description, StringComparer.Ordinal).ThenBy(r => r.Pkid)
            .Select(r => new CourseGroupLookup { Pkid = r.Pkid, Description = r.Description }).ToList();
    }

    private CourseGroup? Find(short pkid) => _rows.FirstOrDefault(r => r.Pkid == pkid);

    private static List<CourseGroup> Ordered(IEnumerable<CourseGroup> rows) =>
        rows.OrderByDescending(r => r.Pkid).Select(Clone).ToList();

    private static CourseGroup Clone(CourseGroup r) => new()
    {
        Pkid = r.Pkid, Description = r.Description, CourseCount = r.CourseCount,
        PartnerCourseGroupCount = r.PartnerCourseGroupCount,
    };
}
