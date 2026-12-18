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

    [Fact]
    public void Hash_IsSalted_AndVerifies()
    {
        var a = PasswordHasher.Hash("P@ssw0rd!", 1000);
        var b = PasswordHasher.Hash("P@ssw0rd!", 1000);

        Assert.NotEqual(a, b);
        Assert.StartsWith("pbkdf2-sha256$1000$", a);
        Assert.True(PasswordHasher.Verify("P@ssw0rd!", a));
        Assert.False(PasswordHasher.Verify("p@ssw0rd!", a));
    }

    [Fact]
    public void Verify_StillAcceptsTheLegacySha256Format()
    {
        var legacy = PasswordHasher.Sha256Hex("P@ssw0rd!");

        Assert.True(PasswordHasher.Verify("P@ssw0rd!", legacy));
        Assert.True(PasswordHasher.Verify("P@ssw0rd!", legacy.ToUpperInvariant()));
        Assert.False(PasswordHasher.Verify("other", legacy));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("pbkdf2-sha256$")]
    [InlineData("pbkdf2-sha256$abc$AAAA$AAAA")]
    [InlineData("pbkdf2-sha256$1000$not-base64$AAAA")]
    [InlineData("pbkdf2-sha256$1000$AAAA$AAAA")]
    public void Verify_RejectsMissingOrMalformedHashes(string? stored) =>
        Assert.False(PasswordHasher.Verify("P@ssw0rd!", stored));

    [Fact]
    public void NeedsUpgrade_IsTrueForLegacyAndWeakHashes_FalseForCurrent()
    {
        Assert.True(PasswordHasher.NeedsUpgrade(PasswordHasher.Sha256Hex("x")));
        Assert.True(PasswordHasher.NeedsUpgrade(PasswordHasher.Hash("x", 1000)));
        Assert.False(PasswordHasher.NeedsUpgrade(PasswordHasher.Hash("x")));
    }
}
