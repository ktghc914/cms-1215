using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;

namespace CMS.API.Tests;

/// <summary>
/// Source-level guardrails for the mechanical rules in CLAUDE.md / CODING_STANDARDS.md.
/// Reads the CMS.API sources next to this project (located via [CallerFilePath], so it works with --artifacts-path).
/// </summary>
public class ArchitectureTests
{
    // Repositories that write without IRowAuditWriter, and why.
    private static readonly Dictionary<string, string> AuditExempt = new()
    {
        ["TokenUsageRepository.cs"] = "ADR 0001: TokenUsageSession / TokenUsageDaily take no row audit",
        ["RowAuditRepository.cs"] = "it is the audit store itself (the writer calls it)",
        ["AuthRepository.cs"] = "password / login writes on AppUser are not row-audited (hashes never leave the API)",
    };

    private static readonly Regex WriteSql = new(@"\b(INSERT\s+INTO|UPDATE\s+dbo\.|DELETE\s+FROM)\b", RegexOptions.IgnoreCase);
    private static readonly Regex AnyCatch = new(@"\bcatch\b(?<filter>\s*\(\s*(?<type>[\w.]+))?");
    private static readonly Regex SqlWord = new(@"\b(SELECT|INSERT|UPDATE|DELETE|FROM|WHERE)\b", RegexOptions.IgnoreCase);
    private static readonly Regex Interpolated = new(@"\$""""""(?<raw>.*?)""""""|\$""(?<s>(?:[^""\\]|\\.)*)""", RegexOptions.Singleline);
    private static readonly Regex Hole = new(@"\{(?<expr>[^{}]*)\}");
    private static readonly Regex SqlConcat = new(@"""[^""\n]*\b(SELECT|INSERT|UPDATE|DELETE)\b[^""\n]*""\s*\+", RegexOptions.IgnoreCase);
    private static readonly Regex ConstString = new(@"(?:const|static\s+readonly)\s+string\s+(?<name>\w+)");

    private static string ApiDir([CallerFilePath] string here = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(here)!, "..", "CMS.API"));

    private static IEnumerable<string> Sources(string folder, string pattern = "*.cs") =>
        Directory.GetFiles(Path.Combine(ApiDir(), folder), pattern);

    // Repository classes only: skip the I*Repository.cs interfaces.
    private static IEnumerable<string> RepositoryFiles() =>
        Sources("Repositories", "*Repository.cs").Where(f => !Path.GetFileName(f).StartsWith('I'));

    // ---- detectors (plain functions so the sanity test below can prove they fail on bad input) ----

    /// <summary>catch blocks that swallow unexpected errors: bare <c>catch</c>, or catching Exception / SystemException.</summary>
    internal static IEnumerable<string> BroadCatches(string source) =>
        AnyCatch.Matches(source)
            .Where(m => !m.Groups["filter"].Success || m.Groups["type"].Value is "Exception" or "System.Exception" or "SystemException")
            .Select(m => m.Value.Trim());

    internal static bool WritesRows(string source) => WriteSql.IsMatch(source);

    /// <summary>Interpolation holes in SQL strings that are not a const / static readonly string of the same file, plus SQL built with '+'.</summary>
    internal static IEnumerable<string> StringBuiltSql(string source)
    {
        var constants = ConstString.Matches(source).Select(m => m.Groups["name"].Value).ToHashSet();

        foreach (Match lit in Interpolated.Matches(source))
        {
            var body = lit.Groups["raw"].Success ? lit.Groups["raw"].Value : lit.Groups["s"].Value;
            if (!SqlWord.IsMatch(body)) continue;
            foreach (Match hole in Hole.Matches(body))
            {
                var expr = hole.Groups["expr"].Value.Trim();
                if (!constants.Contains(expr)) yield return "{" + expr + "}";
            }
        }

        foreach (Match m in SqlConcat.Matches(source)) yield return m.Value.Trim();
    }

    // ---- the rules ----

    [Fact]
    public void Controllers_do_not_catch_unexpected_errors()
    {
        // UnhandledExceptionHandler owns unexpected errors. A catch of one specific exception type is fine.
        var offenders = Sources("Controllers")
            .SelectMany(f => BroadCatches(File.ReadAllText(f)).Select(c => $"{Path.GetFileName(f)}: {c}"))
            .ToList();

        Assert.True(offenders.Count == 0, "Remove broad catch from controllers:\n" + string.Join("\n", offenders));
    }

    [Fact]
    public void Repositories_that_write_inject_IRowAuditWriter()
    {
        var offenders = RepositoryFiles()
            .Where(f => !AuditExempt.ContainsKey(Path.GetFileName(f)))
            .Where(f => { var s = File.ReadAllText(f); return WritesRows(s) && !s.Contains("IRowAuditWriter"); })
            .Select(Path.GetFileName)
            .ToList();

        Assert.True(offenders.Count == 0,
            "These repositories write rows but do not inject IRowAuditWriter (exemptions need an ADR and an entry in AuditExempt):\n"
            + string.Join("\n", offenders));
    }

    [Fact]
    public void Audit_exemptions_are_still_needed()
    {
        // Keeps AuditExempt honest: an entry for a missing file, or for a repository that now injects the writer, is stale.
        var files = RepositoryFiles().ToDictionary(f => Path.GetFileName(f)!, f => File.ReadAllText(f));
        var stale = AuditExempt.Keys
            .Where(name => !files.TryGetValue(name, out var s) || s.Contains("IRowAuditWriter"))
            .ToList();

        Assert.True(stale.Count == 0, "Stale AuditExempt entries: " + string.Join(", ", stale));
    }

    [Fact]
    public void Sql_is_not_string_built()
    {
        // Interpolating a const / static readonly column list is fine; values and other expressions must be Dapper parameters.
        var offenders = Sources("Repositories")
            .SelectMany(f => StringBuiltSql(File.ReadAllText(f)).Select(x => $"{Path.GetFileName(f)}: {x}"))
            .ToList();

        Assert.True(offenders.Count == 0, "Use Dapper parameters instead of building SQL:\n" + string.Join("\n", offenders));
    }

    // ---- the detectors must fail on bad input, or the rules above prove nothing ----

    [Fact]
    public void Detectors_flag_known_violations_and_pass_known_good_code()
    {
        Assert.NotEmpty(BroadCatches("try { } catch { }"));
        Assert.NotEmpty(BroadCatches("try { } catch (Exception ex) { }"));
        Assert.Empty(BroadCatches("try { } catch (TimeZoneNotFoundException) { }"));

        Assert.True(WritesRows("await conn.ExecuteAsync(\"DELETE FROM dbo.Course WHERE pkid = @pkid\")"));
        Assert.False(WritesRows("SELECT * FROM dbo.Course"));

        Assert.NotEmpty(StringBuiltSql("conn.Query($\"SELECT * FROM dbo.Course WHERE Name = '{name}'\")"));
        Assert.NotEmpty(StringBuiltSql("conn.Query(\"SELECT * FROM dbo.Course WHERE Name = '\" + name + \"'\")"));
        Assert.Empty(StringBuiltSql(
            "private const string Cols = \"a, b\";\nconn.Query($\"SELECT {Cols} FROM dbo.Course WHERE pkid = @pkid\")"));
    }
}
