namespace CMS.API.Models;

/// <summary>One dbo.RowAudit row (pkid is IDENTITY and never inserted).</summary>
public class RowAudit
{
    public const int TableNameMax = 50;
    public const int UserNameMax = 100;
    public const int PrimaryKeyValuesMax = 100;
    public const int ActionDescMax = 1000;

    public string TableName { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string PrimaryKeyValues { get; set; } = string.Empty;

    /// <summary>"Insert" | "Update" | "Delete".</summary>
    public string ActionType { get; set; } = string.Empty;

    public string? ActionDesc { get; set; }
    public DateTime DateTime { get; set; }
}
