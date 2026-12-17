using CMS.API.Models;
using CMS.API.Repositories;

namespace CMS.API.Tests;

/// <summary>In-memory ICourseRepository (incl. both n-n junctions) so API tests don't need SQL Server.</summary>
public class FakeCourseRepository : ICourseRepository
{
    public static readonly List<CertificationLookup> Certifications =
    [
        new() { Pkid = 5, Title = "Cisco Certified CCNA" },
        new() { Pkid = 1, Title = "Microsoft Certified Technology Speclist" },
        new() { Pkid = 3, Title = "Red Hat Certified Engineer" },
    ];

    public static readonly List<JobCategoryLookup> JobCategories =
    [
        new() { Pkid = 1, Description = "網路系統工程 System Engineer" },
        new() { Pkid = 15, Description = "網路通訊 System Communication" },
        new() { Pkid = 16, Description = "雲端技術 Cloud - Microsoft Azure" },
    ];

    private static readonly Dictionary<short, string> Partners = new() { [1] = "Microsoft", [2] = "Cisco" };
    private static readonly Dictionary<short, string> Groups = new() { [15] = "ITIL系列認證", [31] = "專案管理實務應用系列" };
    private static readonly Dictionary<byte, string> Statuses = new() { [1] = "草稿", [2] = "上架中" };

    private readonly List<Row> _rows =
    [
        new(new CourseRequest
        {
            Pkid = 100, DisplayOrder = 1, CourseId = "AZ-900", ProdCourseId = "AZ900", Title = "Azure 基礎",
            FriendlyUrl = "az-900", PartnerPkid = 1, CourseGroupPkid = 15, PublishStatusPkid = 2,
            ScheduleOn = new DateOnly(2025, 1, 10), ScheduleOff = new DateOnly(2035, 1, 10), Hour = 7,
            ListPrice = 9000, LearningCredit = 1.5m, CanRepeat = true, Outline = "大綱內容",
            CertificationPkids = [1], JobCategoryPkids = [16, 1],
        }) { FaqCount = 2 },
        new(new CourseRequest
        {
            Pkid = 101, DisplayOrder = 0, CourseId = "CCNA", ProdCourseId = "CCNA01", Title = "CCNA 100% 實作",
            OfficialTitle = "Implementing and Administering Cisco Solutions", FriendlyUrl = "ccna",
            PartnerPkid = 2, CourseGroupPkid = null, PublishStatusPkid = 1,
            ScheduleOn = new DateOnly(2024, 6, 1), ScheduleOff = new DateOnly(2026, 6, 1), Hour = 35,
            ListPrice = 28000, LearningCredit = 0, CanRepeat = false, CertificationPkids = [5],
        }),
        new(new CourseRequest
        {
            Pkid = 102, DisplayOrder = 1, CourseId = "PMP_A", ProdCourseId = "PMP", Title = "PMP 專案管理",
            FriendlyUrl = "pmp", PartnerPkid = 1, CourseGroupPkid = 31, PublishStatusPkid = 2,
            ScheduleOn = new DateOnly(2026, 3, 1), ScheduleOff = new DateOnly(2036, 3, 1), Hour = 35,
            ListPrice = 18000, LearningCredit = 3, CanRepeat = true,
        }) { RelatedLinkCount = 3 },
        new(new CourseRequest
        {
            Pkid = 103, DisplayOrder = 2, CourseId = "RH124", ProdCourseId = "RH124", Title = "Red Hat 系統管理",
            FriendlyUrl = "rh124", PartnerPkid = 2, CourseGroupPkid = null, PublishStatusPkid = 2,
            ScheduleOn = new DateOnly(2025, 9, 1), ScheduleOff = new DateOnly(2035, 9, 1), Hour = 28,
            ListPrice = 25000, LearningCredit = 2, CanRepeat = false, JobCategoryPkids = [1],
        }) { HotCourseCount = 1 },
    ];

    private readonly object _lock = new();
    private int _nextPkid = 5000;

    public Task<IEnumerable<Course>> GetAllAsync()
    {
        lock (_lock) return Task.FromResult<IEnumerable<Course>>(Ordered(_rows));
    }

    public Task<IEnumerable<Course>> QueryAsync(CourseQuery q)
    {
        lock (_lock)
        {
            IEnumerable<Row> rows = _rows;
            if (!string.IsNullOrWhiteSpace(q.Keyword))
            {
                var k = q.Keyword.Trim();
                bool Has(string? v) => v?.Contains(k, StringComparison.OrdinalIgnoreCase) == true;
                rows = rows.Where(r => Has(r.Data.Title) || Has(r.Data.OfficialTitle) || Has(r.Data.CourseId)
                                       || Has(r.Data.ProdCourseId) || Has(r.Data.FriendlyUrl));
            }
            if (q.PartnerPkid.HasValue) rows = rows.Where(r => r.Data.PartnerPkid == q.PartnerPkid);
            if (q.CourseGroupPkid.HasValue) rows = rows.Where(r => r.Data.CourseGroupPkid == q.CourseGroupPkid);
            if (q.PublishStatusPkid.HasValue) rows = rows.Where(r => r.Data.PublishStatusPkid == q.PublishStatusPkid);
            if (q.CertificationPkid.HasValue) rows = rows.Where(r => r.Data.CertificationPkids.Contains(q.CertificationPkid.Value));
            if (q.JobCategoryPkid.HasValue) rows = rows.Where(r => r.Data.JobCategoryPkids.Contains(q.JobCategoryPkid.Value));
            if (q.CanRepeat.HasValue) rows = rows.Where(r => r.Data.CanRepeat == q.CanRepeat);
            if (q.ScheduleOnFrom.HasValue) rows = rows.Where(r => r.Data.ScheduleOn >= q.ScheduleOnFrom);
            if (q.ScheduleOnTo.HasValue) rows = rows.Where(r => r.Data.ScheduleOn <= q.ScheduleOnTo);
            if (q.ScheduleOffFrom.HasValue) rows = rows.Where(r => r.Data.ScheduleOff >= q.ScheduleOffFrom);
            if (q.ScheduleOffTo.HasValue) rows = rows.Where(r => r.Data.ScheduleOff <= q.ScheduleOffTo);
            return Task.FromResult<IEnumerable<Course>>(Ordered(rows));
        }
    }

    public Task<Course?> GetByIdAsync(int pkid)
    {
        lock (_lock) return Task.FromResult(Find(pkid) is { } r ? ToDetail(r) : null);
    }

    public Task<Course> CreateAsync(CourseRequest request)
    {
        lock (_lock)
        {
            request.Pkid = _nextPkid++;
            var row = new Row(Copy(request));
            _rows.Add(row);
            return Task.FromResult(ToDetail(row));
        }
    }

    public Task<bool> UpdateAsync(CourseRequest request)
    {
        lock (_lock)
        {
            var existing = Find(request.Pkid ?? 0);
            if (existing is null) return Task.FromResult(false);
            existing.Data = Copy(request);
            return Task.FromResult(true);
        }
    }

    public Task<bool> DeleteAsync(int pkid)
    {
        lock (_lock) return Task.FromResult(_rows.RemoveAll(r => r.Data.Pkid == pkid) > 0);
    }

    /// <summary>Junction rows for a course (null when the course doesn't exist) — lets tests see the n-n state.</summary>
    public (List<int> Certs, List<short> Jobs)? Links(int pkid)
    {
        lock (_lock) return Find(pkid) is { } r ? (r.Data.CertificationPkids.ToList(), r.Data.JobCategoryPkids.ToList()) : null;
    }

    private Row? Find(int pkid) => _rows.FirstOrDefault(r => r.Data.Pkid == pkid);

    private static List<Course> Ordered(IEnumerable<Row> rows) =>
        rows.OrderBy(r => r.Data.DisplayOrder).ThenByDescending(r => r.Data.Pkid).Select(ToListItem).ToList();

    private static Course ToListItem(Row r)
    {
        var d = r.Data;
        return new Course
        {
            Pkid = d.Pkid ?? 0, DisplayOrder = d.DisplayOrder ?? 0, CourseId = d.CourseId, ProdCourseId = d.ProdCourseId,
            Title = d.Title, PartnerPkid = d.PartnerPkid, CourseGroupPkid = d.CourseGroupPkid,
            PublishStatusPkid = d.PublishStatusPkid, ScheduleOn = d.ScheduleOn!.Value, ScheduleOff = d.ScheduleOff!.Value,
            Hour = d.Hour, ListPrice = d.ListPrice, LearningCredit = d.LearningCredit, CanRepeat = d.CanRepeat ?? false,
            FaqCount = r.FaqCount, RelatedLinkCount = r.RelatedLinkCount, HotCourseCount = r.HotCourseCount,
            Partner = new PartnerLookup { Pkid = d.PartnerPkid, Name = Partners.GetValueOrDefault(d.PartnerPkid, "?") },
            CourseGroup = d.CourseGroupPkid is { } g
                ? new CourseGroupLookup { Pkid = g, Description = Groups.GetValueOrDefault(g, "?") } : null,
            PublishStatus = new PublishStatusLookup
                { Pkid = d.PublishStatusPkid, Description = Statuses.GetValueOrDefault(d.PublishStatusPkid, "?") },
        };
    }

    private static Course ToDetail(Row r)
    {
        var c = ToListItem(r);
        var d = r.Data;
        c.OfficialTitle = d.OfficialTitle;
        c.FriendlyUrl = d.FriendlyUrl;
        c.Material = d.Material;
        c.Objective = d.Objective;
        c.Target = d.Target;
        c.Prerequisites = d.Prerequisites;
        c.Outline = d.Outline;
        c.TowardCertOrExam = d.TowardCertOrExam;
        c.Note = d.Note;
        c.OtherInfo = d.OtherInfo;
        c.Certifications = Certifications.Where(x => d.CertificationPkids.Contains(x.Pkid)).OrderBy(x => x.Title).ToList();
        c.JobCategories = JobCategories.Where(x => d.JobCategoryPkids.Contains(x.Pkid)).OrderBy(x => x.Description).ToList();
        return c;
    }

    private static CourseRequest Copy(CourseRequest r) => new()
    {
        Pkid = r.Pkid, Title = r.Title, OfficialTitle = r.OfficialTitle, CourseId = r.CourseId,
        ProdCourseId = r.ProdCourseId, FriendlyUrl = r.FriendlyUrl, DisplayOrder = r.DisplayOrder,
        PartnerPkid = r.PartnerPkid, CourseGroupPkid = r.CourseGroupPkid, PublishStatusPkid = r.PublishStatusPkid,
        ScheduleOn = r.ScheduleOn, ScheduleOff = r.ScheduleOff, Hour = r.Hour, ListPrice = r.ListPrice,
        LearningCredit = r.LearningCredit, CanRepeat = r.CanRepeat, Material = r.Material, Objective = r.Objective,
        Target = r.Target, Prerequisites = r.Prerequisites, Outline = r.Outline, TowardCertOrExam = r.TowardCertOrExam,
        Note = r.Note, OtherInfo = r.OtherInfo,
        CertificationPkids = r.CertificationPkids.ToList(), JobCategoryPkids = r.JobCategoryPkids.ToList(),
    };

    private class Row(CourseRequest data)
    {
        public CourseRequest Data { get; set; } = data;
        public int FaqCount { get; init; }
        public int RelatedLinkCount { get; init; }
        public int HotCourseCount { get; init; }
    }
}
