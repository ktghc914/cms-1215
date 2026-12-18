using CMS.API.Security;

namespace CMS.API.Tests;

public class PasswordGeneratorTests
{
    [Fact]
    public void Create_MeetsThePolicy_HasTheExpectedLength_AndAvoidsLookAlikes()
    {
        for (var i = 0; i < 200; i++)
        {
            var password = PasswordGenerator.Create();

            Assert.Equal(PasswordGenerator.Length, password.Length);
            Assert.True(PasswordPolicy.IsComplexEnough(password));
            Assert.Equal(4, PasswordPolicy.CountClasses(password));
            Assert.DoesNotContain(password, c => "0O1lI".Contains(c));
        }
    }

    [Fact]
    public void Create_IsDifferentEachTime() =>
        Assert.Equal(100, Enumerable.Range(0, 100).Select(_ => PasswordGenerator.Create()).Distinct().Count());
}
