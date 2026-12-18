using System.Security.Cryptography;

namespace CMS.API.Security;

/// <summary>Random one-time passwords for new and reset accounts. They always meet <see cref="PasswordPolicy"/>.</summary>
public static class PasswordGenerator
{
    // No look-alike characters (0/O, 1/l/I), so the password can be read out or typed from a screen.
    private const string Upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private const string Lower = "abcdefghijkmnopqrstuvwxyz";
    private const string Digits = "23456789";
    private const string Symbols = "!@#$%*?-_";
    public const int Length = 16;

    public static string Create()
    {
        var all = Upper + Lower + Digits + Symbols;
        var chars = new List<char>(Length)
        {
            Pick(Upper), Pick(Lower), Pick(Digits), Pick(Symbols),
        };
        while (chars.Count < Length) chars.Add(Pick(all));

        RandomNumberGenerator.Shuffle(System.Runtime.InteropServices.CollectionsMarshal.AsSpan(chars));
        return new string([.. chars]);
    }

    private static char Pick(string alphabet) => alphabet[RandomNumberGenerator.GetInt32(alphabet.Length)];
}
