namespace CMS.API.Security;

/// <summary>
/// New-password complexity: at least 8 characters and at least 3 of the 4 classes
/// uppercase A–Z, lowercase a–z, digit 0–9, symbol (ASCII punctuation such as <c>!@#$%</c>).
/// Other characters (spaces, CJK, …) are allowed but don't count towards a class.
/// The UI (<c>password-policy.ts</c>) applies the same rule.
/// </summary>
public static class PasswordPolicy
{
    public const int MinLength = 8;
    public const int MinClasses = 3;

    public const string ComplexityMessage =
        "密碼長度至少需 8 碼，且內容須至少包含四種字元的其中三種：大寫英文／小寫英文／數字／符號 " +
        "(Password must be at least 8 characters and contain at least 3 of the 4 classes: uppercase / lowercase / digit / symbol.)";

    public static bool IsComplexEnough(string password) =>
        password.Length >= MinLength && CountClasses(password) >= MinClasses;

    public static int CountClasses(string password)
    {
        var upper = password.Any(char.IsAsciiLetterUpper);
        var lower = password.Any(char.IsAsciiLetterLower);
        var digit = password.Any(char.IsAsciiDigit);
        var symbol = password.Any(c => char.IsAscii(c) && (char.IsPunctuation(c) || char.IsSymbol(c)));
        return (upper ? 1 : 0) + (lower ? 1 : 0) + (digit ? 1 : 0) + (symbol ? 1 : 0);
    }
}
