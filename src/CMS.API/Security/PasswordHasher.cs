using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace CMS.API.Security;

/// <summary>
/// Password hashing. New hashes are salted PBKDF2-SHA256 (<c>pbkdf2-sha256$iterations$salt$hash</c>, base64).
/// Rows written before that are unsalted SHA-256 hex (64 chars): they still verify, and
/// <see cref="NeedsUpgrade"/> tells the caller to store a new-format hash after a successful sign-in.
/// </summary>
public static class PasswordHasher
{
    private const string Prefix = "pbkdf2-sha256$";
    private const int SaltBytes = 16;
    private const int HashBytes = 32;
    private const int MaxIterations = 10_000_000;

    /// <summary>Work factor for new hashes.</summary>
    public const int DefaultIterations = 600_000;

    /// <summary>SHA-256 over the UTF-8 bytes, as lowercase hex (64 chars). The legacy format.</summary>
    public static string Sha256Hex(string password) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(password)));

    /// <summary>A new salted hash of <paramref name="password"/>.</summary>
    public static string Hash(string password, int iterations = DefaultIterations)
    {
        var salt = RandomNumberGenerator.GetBytes(SaltBytes);
        var hash = Derive(password, salt, iterations);
        return $"{Prefix}{iterations.ToString(CultureInfo.InvariantCulture)}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }

    /// <summary>True when <paramref name="password"/> matches <paramref name="stored"/> (either format). Constant-time compare.</summary>
    public static bool Verify(string password, string? stored)
    {
        if (string.IsNullOrEmpty(stored)) return false;
        stored = stored.Trim();

        if (!stored.StartsWith(Prefix, StringComparison.Ordinal))
        {
            var legacy = Encoding.ASCII.GetBytes(Sha256Hex(password));
            var given = Encoding.ASCII.GetBytes(stored.ToLowerInvariant());
            return CryptographicOperations.FixedTimeEquals(legacy, given);
        }

        if (!TryParse(stored, out var iterations, out var salt, out var expected)) return false;
        return CryptographicOperations.FixedTimeEquals(Derive(password, salt, iterations), expected);
    }

    /// <summary>True when <paramref name="stored"/> is in the legacy format or uses fewer iterations than the current default.</summary>
    public static bool NeedsUpgrade(string stored) =>
        !(TryParse(stored.Trim(), out var iterations, out _, out _) && iterations >= DefaultIterations);

    /// <summary>
    /// Does the same work as a real check against a throwaway hash, so that an unknown account takes about
    /// as long to refuse as a wrong password.
    /// </summary>
    public static void SpendVerifyTime(string password) => Verify(password, DummyHash.Value);

    private static class DummyHash
    {
        public static readonly string Value = Hash("not-a-real-password");
    }

    private static byte[] Derive(string password, byte[] salt, int iterations) =>
        Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(password), salt, iterations, HashAlgorithmName.SHA256, HashBytes);

    private static bool TryParse(string stored, out int iterations, out byte[] salt, out byte[] hash)
    {
        iterations = 0;
        salt = [];
        hash = [];
        if (!stored.StartsWith(Prefix, StringComparison.Ordinal)) return false;

        var parts = stored[Prefix.Length..].Split('$');
        if (parts.Length != 3) return false;
        if (!int.TryParse(parts[0], NumberStyles.None, CultureInfo.InvariantCulture, out iterations)) return false;
        if (iterations is < 1 or > MaxIterations) return false;

        try
        {
            salt = Convert.FromBase64String(parts[1]);
            hash = Convert.FromBase64String(parts[2]);
        }
        catch (FormatException)
        {
            return false;
        }

        return salt.Length > 0 && hash.Length == HashBytes;
    }
}
