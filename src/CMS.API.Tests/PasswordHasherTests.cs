using CMS.API.Security;

namespace CMS.API.Tests;

public class PasswordHasherTests
{
    [Theory]
    // Standard SHA-256 test vectors
    [InlineData("", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")]
    [InlineData("abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")]
    public void Sha256Hex_MatchesKnownVectors(string input, string expected) =>
        Assert.Equal(expected, PasswordHasher.Sha256Hex(input));

    [Fact]
    public void Sha256Hex_IsLowercase64Hex() =>
        Assert.Matches("^[0-9a-f]{64}$", PasswordHasher.Sha256Hex("P@ssw0rd"));

    [Fact]
    public void Sha256Hex_HashesUtf8Bytes()
    {
        // "密" in UTF-8 is E5 AF 86; UTF-16 would give a different digest.
        var utf8 = Convert.ToHexStringLower(
            System.Security.Cryptography.SHA256.HashData(new byte[] { 0xE5, 0xAF, 0x86 }));
        Assert.Equal(utf8, PasswordHasher.Sha256Hex("密"));
    }
}
