using System.Security.Cryptography;
using System.Text;

namespace CMS.API.Security;

/// <summary>Password hash format shared with the existing AppUser rows.</summary>
public static class PasswordHasher
{
    /// <summary>SHA-256 over the UTF-8 bytes, as lowercase hex (64 chars).</summary>
    public static string Sha256Hex(string password) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(password)));
}
