using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>In-memory IPartnerRepository so API tests don't need SQL Server.</summary>
public class FakePartnerRepository : IPartnerRepository
{
    private readonly List<Partner> _rows =
    [
        new()
        {
            Pkid = 107, Name = "國際標準課程", AppKey = "ISO", NameOnPartnerMenu = "國際標準",
            NameOnCourseDetailPage = "ISO", DisplayOrder = 1, ImageFilename = "iso.svg", CourseCount = 12,
        },
        new()
        {
            Pkid = 123, Name = "Fortinet資安專家認證課程", AppKey = "Fortinet", NameOnPartnerMenu = "Fortinet資安專家認證課程",
            NameOnCourseDetailPage = "Fortinet", DisplayOrder = 0, ImageFilename = "Fortinet.png",
        },
        new()
        {
            Pkid = 131, Name = "OffSec", AppKey = "OffSec", NameOnPartnerMenu = "OffSec",
            NameOnCourseDetailPage = "OffSec", DisplayOrder = 1, ImageFilename = null, Promotion2Count = 2,
        },
    ];

    private readonly object _lock = new();
    private short _nextPkid = 200;

    public Task<IEnumerable<Partner>> GetAllAsync()
    {
        lock (_lock) return Task.FromResult<IEnumerable<Partner>>(Ordered(_rows));
    }

    public Task<IEnumerable<Partner>> QueryAsync(PartnerQuery query)
    {
        lock (_lock)
        {
            IEnumerable<Partner> q = _rows;
            if (!string.IsNullOrWhiteSpace(query.Keyword))
            {
                var k = query.Keyword.Trim();
                q = q.Where(r => new[] { r.Name, r.AppKey, r.NameOnPartnerMenu, r.NameOnCourseDetailPage, r.ImageFilename }
                    .Any(v => v?.Contains(k, StringComparison.OrdinalIgnoreCase) == true));
            }
            return Task.FromResult<IEnumerable<Partner>>(Ordered(q));
        }
    }

    public Task<Partner?> GetByIdAsync(short pkid)
    {
        lock (_lock) return Task.FromResult(Find(pkid) is { } r ? Clone(r) : null);
    }

    public Task<Partner> CreateAsync(PartnerRequest request)
    {
        lock (_lock)
        {
            var row = new Partner { Pkid = _nextPkid++ };
            Apply(row, request);
            _rows.Add(row);
            return Task.FromResult(Clone(row));
        }
    }

    public Task<bool> UpdateAsync(PartnerRequest request)
    {
        lock (_lock)
        {
            var existing = Find(request.Pkid ?? 0);
            if (existing is null) return Task.FromResult(false);
            Apply(existing, request);
            return Task.FromResult(true);
        }
    }

    public Task<bool> DeleteAsync(short pkid)
    {
        lock (_lock) return Task.FromResult(_rows.RemoveAll(r => r.Pkid == pkid) > 0);
    }

    public IEnumerable<PartnerLookup> Lookups()
    {
        lock (_lock) return _rows.OrderBy(r => r.DisplayOrder).ThenBy(r => r.Name, StringComparer.Ordinal)
            .Select(r => new PartnerLookup { Pkid = r.Pkid, Name = r.Name }).ToList();
    }

    private Partner? Find(short pkid) => _rows.FirstOrDefault(r => r.Pkid == pkid);

    private static List<Partner> Ordered(IEnumerable<Partner> rows) =>
        rows.OrderBy(r => r.DisplayOrder).ThenBy(r => r.Pkid).Select(Clone).ToList();

    private static void Apply(Partner row, PartnerRequest r)
    {
        row.Name = r.Name;
        row.AppKey = r.AppKey;
        row.NameOnPartnerMenu = r.NameOnPartnerMenu;
        row.NameOnCourseDetailPage = r.NameOnCourseDetailPage;
        row.DisplayOrder = r.DisplayOrder;
        row.ImageFilename = r.ImageFilename;
    }

    private static Partner Clone(Partner r) => new()
    {
        Pkid = r.Pkid, Name = r.Name, AppKey = r.AppKey, NameOnPartnerMenu = r.NameOnPartnerMenu,
        NameOnCourseDetailPage = r.NameOnCourseDetailPage, DisplayOrder = r.DisplayOrder,
        ImageFilename = r.ImageFilename, CourseCount = r.CourseCount, CertificationCount = r.CertificationCount,
        PartnerCourseGroupCount = r.PartnerCourseGroupCount, Promotion2Count = r.Promotion2Count,
    };
}
