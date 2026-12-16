using CMS.API.Security;

namespace CMS.API.Tests;

public class PasswordPolicyTests
{
    [Theory]
    [InlineData("Abcdefg1", true)]     // upper + lower + digit
    [InlineData("abcdef1!", true)]     // lower + digit + symbol
    [InlineData("ABCDEF1!", true)]     // upper + digit + symbol
    [InlineData("Abcdefg!", true)]     // upper + lower + symbol
    [InlineData("Ab1!Ab1!", true)]     // all four
    [InlineData("Ab1!xyz", false)]     // 7 chars, all four classes
    [InlineData("abcdefgh", false)]    // one class
    [InlineData("abcdefg1", false)]    // two classes
    [InlineData("ABCDEFG!", false)]    // two classes
    [InlineData("12345678", false)]    // one class
    [InlineData("abc defg 1", false)]  // space is not a symbol
    [InlineData("密碼密碼密碼Ab", false)] // CJK doesn't count as a class
    [InlineData("", false)]
    public void IsComplexEnough(string password, bool expected) =>
        Assert.Equal(expected, PasswordPolicy.IsComplexEnough(password));

    [Theory]
    [InlineData("!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~")]
    public void EveryAsciiPunctuationCountsAsSymbol(string symbols)
    {
        foreach (var c in symbols)
            Assert.Equal(1, PasswordPolicy.CountClasses(c.ToString()));
    }
}
