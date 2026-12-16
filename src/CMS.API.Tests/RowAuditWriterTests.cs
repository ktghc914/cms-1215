using System.Security.Claims;
using CMS.API.Auditing;
using CMS.API.Models;
using CMS.API.Security;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;

namespace CMS.API.Tests;

public class RowAuditWriterTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 16, 9, 30, 0, TimeSpan.FromHours(8));

    private readonly FakeRowAuditRepository _repo = new();
    private readonly HttpContextAccessor _accessor = new();

    private RowAuditWriter CreateWriter() => new(_repo, _accessor, new FixedTimeProvider(Now));

    private void SignIn(string userName)
    {
        var identity = new ClaimsIdentity(
            [new Claim(JwtTokenService.UserIdClaim, "u1"), new Claim(JwtTokenService.UserNameClaim, userName)],
            authenticationType: "Bearer", JwtTokenService.UserNameClaim, JwtTokenService.RoleClaim);
        _accessor.HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) };
    }

    private RowAudit SingleRow() => Assert.Single(_repo.Rows);

    // ---------------------------------------------------------------- test entities

    private class Widget
    {
        public int Pkid { get; set; }
        public int DisplayOrder { get; set; }               // not a string: skipped for ActionDesc
        public string Code { get; set; } = string.Empty;    // first string property
        public string? Title { get; set; }
        public decimal Price { get; set; }
        public DateOnly? ScheduleOn { get; set; }
        public bool IsActive { get; set; }
        public int Total => DisplayOrder * 2;                // computed: never compared
        public PartnerLookup? Partner { get; set; }          // nav object: never compared
        public List<int> Tags { get; set; } = [];            // n-n list: never compared
    }

    private class NoStrings { public short Pkid { get; set; } public int Value { get; set; } }

    private class NoPkid { public string Name { get; set; } = "x"; }

    private class BaseEntity { public long Pkid { get; set; } public string? BaseName { get; set; } }

    private class Derived : BaseEntity { public string? OwnName { get; set; } }

    private static Widget NewWidget() => new()
    {
        Pkid = 42, DisplayOrder = 1, Code = "W-01", Title = "Widget", Price = 9.5m,
        ScheduleOn = new DateOnly(2026, 1, 1), IsActive = true,
    };

    // ---------------------------------------------------------------- Insert / Delete

    [Fact]
    public async Task LogInsert_WritesFirstStringProperty_AsActionDesc()
    {
        SignIn("Admin User");
        await CreateWriter().LogInsertAsync("Widget", NewWidget());

        var row = SingleRow();
        Assert.Equal("Widget", row.TableName);
        Assert.Equal("Admin User", row.UserName);
        Assert.Equal("42", row.PrimaryKeyValues);
        Assert.Equal("Insert", row.ActionType);
        Assert.Equal("W-01", row.ActionDesc);
        Assert.Equal(Now.DateTime, row.DateTime);
    }

    [Fact]
    public async Task LogDelete_WritesFirstStringProperty_AsActionDesc()
    {
        SignIn("Admin User");
        await CreateWriter().LogDeleteAsync("Widget", NewWidget());

        var row = SingleRow();
        Assert.Equal("Delete", row.ActionType);
        Assert.Equal("W-01", row.ActionDesc);
        Assert.Equal("42", row.PrimaryKeyValues);
    }

    [Fact]
    public async Task LogInsert_RealModel_UsesFirstDeclaredString()
    {
        var course = new Course { Pkid = 7, CourseId = "C001", ProdCourseId = "P001", Title = "Angular" };
        await CreateWriter().LogInsertAsync("Course", course);

        Assert.Equal("C001", SingleRow().ActionDesc);
    }

    [Fact]
    public async Task LogInsert_NoStringProperty_WritesNullActionDesc()
    {
        await CreateWriter().LogInsertAsync("NoStrings", new NoStrings { Pkid = 3 });

        var row = SingleRow();
        Assert.Null(row.ActionDesc);
        Assert.Equal("3", row.PrimaryKeyValues);
    }

    [Fact]
    public void FirstStringValue_BaseClassPropertiesComeFirst() =>
        Assert.Equal("base", RowAuditWriter.FirstStringValue(new Derived { BaseName = "base", OwnName = "own" }));

    // ---------------------------------------------------------------- Update

    [Fact]
    public async Task LogUpdate_ListsExactlyTheChangedPropertyNames()
    {
        SignIn("Admin User");
        var before = NewWidget();
        var after = NewWidget();
        after.Title = "Renamed";
        after.Price = 10m;
        after.ScheduleOn = null;

        await CreateWriter().LogUpdateAsync("Widget", before, after);

        var row = SingleRow();
        Assert.Equal("Update", row.ActionType);
        Assert.Equal("Title,Price,ScheduleOn", row.ActionDesc);
        Assert.Equal("42", row.PrimaryKeyValues);
    }

    [Fact]
    public void ChangedPropertyNames_EmptyWhenNothingChanged() =>
        Assert.Equal(string.Empty, RowAuditWriter.ChangedPropertyNames(NewWidget(), NewWidget()));

    [Fact]
    public async Task LogUpdate_NothingChanged_WritesNoRow()
    {
        await CreateWriter().LogUpdateAsync("Widget", NewWidget(), NewWidget());
        Assert.Empty(_repo.Rows);
    }

    [Fact]
    public void ChangedPropertyNames_IgnoresComputedNavAndListProperties()
    {
        var before = NewWidget();
        var after = NewWidget();
        after.Partner = new PartnerLookup();   // different reference
        after.Tags = [1, 2];

        Assert.Equal(string.Empty, RowAuditWriter.ChangedPropertyNames(before, after));

        after.DisplayOrder = 5;                // Total (computed) changes too, but only DisplayOrder is listed
        Assert.Equal("DisplayOrder", RowAuditWriter.ChangedPropertyNames(before, after));
    }

    [Fact]
    public void ChangedPropertyNames_NullToValueCounts()
    {
        var before = NewWidget();
        before.Title = null;
        Assert.Equal("Title", RowAuditWriter.ChangedPropertyNames(before, NewWidget()));
    }

    // ---------------------------------------------------------------- PrimaryKeyValues / UserName / truncation

    [Fact]
    public void PrimaryKeyValue_ReadsPkid()
    {
        Assert.Equal("42", RowAuditWriter.PrimaryKeyValue(NewWidget()));
        Assert.Equal("9", RowAuditWriter.PrimaryKeyValue(new Derived { Pkid = 9 }));
    }

    [Fact]
    public async Task MissingPkid_Throws() =>
        await Assert.ThrowsAsync<InvalidOperationException>(() => CreateWriter().LogInsertAsync("NoPkid", new NoPkid()));

    [Fact]
    public async Task UserName_IsSystem_WithoutHttpContext()
    {
        await CreateWriter().LogInsertAsync("Widget", NewWidget());
        Assert.Equal("system", SingleRow().UserName);
    }

    [Fact]
    public async Task UserName_IsSystem_WhenNotAuthenticated()
    {
        _accessor.HttpContext = new DefaultHttpContext();   // anonymous principal
        await CreateWriter().LogInsertAsync("Widget", NewWidget());
        Assert.Equal("system", SingleRow().UserName);
    }

    [Fact]
    public async Task ActionDesc_IsTruncatedAt1000Characters()
    {
        var widget = NewWidget();
        widget.Code = new string('x', 1500);

        await CreateWriter().LogInsertAsync("Widget", widget);

        var desc = SingleRow().ActionDesc!;
        Assert.Equal(1000, desc.Length);
        Assert.Equal(new string('x', 1000), desc);
    }

    [Fact]
    public async Task ActionDesc_Exactly1000Characters_IsKept()
    {
        var widget = NewWidget();
        widget.Code = new string('y', 1000);

        await CreateWriter().LogInsertAsync("Widget", widget);

        Assert.Equal(widget.Code, SingleRow().ActionDesc);
    }

    // ---------------------------------------------------------------- transaction pass-through

    [Fact]
    public async Task InsertUpdateDelete_WriteOnTheCallersTransaction()
    {
        var tx = new StubTransaction();
        var writer = CreateWriter();
        var after = NewWidget();
        after.Title = "Renamed";

        await writer.LogInsertAsync("Widget", NewWidget(), tx);
        await writer.LogUpdateAsync("Widget", NewWidget(), after, tx);
        await writer.LogDeleteAsync("Widget", NewWidget(), tx);

        Assert.Equal(3, _repo.Transactions.Count);
        Assert.All(_repo.Transactions, t => Assert.Same(tx, t));
    }

    // ---------------------------------------------------------------- junction (n-n) update against a parent row

    [Fact]
    public async Task LogJunctionUpdate_AddedOnly_ListsAddedItems()
    {
        await CreateWriter().LogJunctionUpdateAsync("AppRole", 2, "MenuItemRole", ["Partner", "AppUser"], []);

        var row = SingleRow();
        Assert.Equal("AppRole", row.TableName);
        Assert.Equal("Update", row.ActionType);
        Assert.Equal("MenuItemRole added: AppUser,Partner", row.ActionDesc);
    }

    [Fact]
    public async Task LogJunctionUpdate_RemovedOnly_ListsRemovedItems()
    {
        await CreateWriter().LogJunctionUpdateAsync("AppRole", 2, "MenuItemRole", [], ["Course"]);

        Assert.Equal("MenuItemRole removed: Course", SingleRow().ActionDesc);
    }

    [Fact]
    public async Task LogJunctionUpdate_AddedAndRemoved_ListsBoth()
    {
        await CreateWriter().LogJunctionUpdateAsync("AppRole", 2, "MenuItemRole", ["AppUser"], ["Partner", "Course"]);

        Assert.Equal("MenuItemRole added: AppUser; removed: Course,Partner", SingleRow().ActionDesc);
    }

    [Fact]
    public async Task LogJunctionUpdate_NoChange_WritesNoRow()
    {
        await CreateWriter().LogJunctionUpdateAsync("AppRole", 2, "MenuItemRole", [], []);
        Assert.Empty(_repo.Rows);
    }

    [Fact]
    public async Task LogJunctionUpdate_FillsPrimaryKeyUserAndTransaction()
    {
        SignIn("Admin User");
        var tx = new StubTransaction();

        await CreateWriter().LogJunctionUpdateAsync("AppRole", 7, "MenuItemRole", ["AppUser"], [], tx);

        var row = SingleRow();
        Assert.Equal("7", row.PrimaryKeyValues);
        Assert.Equal("Admin User", row.UserName);
        Assert.Equal(Now.DateTime, row.DateTime);
        Assert.Same(tx, Assert.Single(_repo.Transactions));
    }

    [Fact]
    public async Task LogJunctionUpdate_WithoutSignIn_IsSystem()
    {
        await CreateWriter().LogJunctionUpdateAsync("AppRole", 2, "MenuItemRole", ["AppUser"], []);
        Assert.Equal("system", SingleRow().UserName);
    }

    [Fact]
    public async Task Program_RegistersWriter_WithHttpContextAccessor()
    {
        await using var factory = new CmsApiFactory();
        using var scope = factory.Services.CreateScope();

        Assert.IsType<RowAuditWriter>(scope.ServiceProvider.GetRequiredService<IRowAuditWriter>());
        Assert.NotNull(scope.ServiceProvider.GetService<IHttpContextAccessor>());
    }

    /// <summary>A transaction identity only: the fake repository never touches it.</summary>
    private sealed class StubTransaction : System.Data.IDbTransaction
    {
        public System.Data.IDbConnection? Connection => null;
        public System.Data.IsolationLevel IsolationLevel => System.Data.IsolationLevel.ReadCommitted;
        public void Commit() { }
        public void Rollback() { }
        public void Dispose() { }
    }

    private sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now.ToUniversalTime();
        public override TimeZoneInfo LocalTimeZone => TimeZoneInfo.CreateCustomTimeZone("UTC+8", now.Offset, "UTC+8", "UTC+8");
    }
}
