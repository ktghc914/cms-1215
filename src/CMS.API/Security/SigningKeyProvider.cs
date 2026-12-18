using CMS.API.Repositories;

namespace CMS.API.Security;

/// <summary>
/// Where the JWT signing key comes from. A key supplied through configuration (the <c>Jwt:SigningKey</c> setting,
/// e.g. the <c>Jwt__SigningKey</c> environment variable) wins, so a deployment can keep the secret outside the
/// database. Without one, the SysConfig 'appConfig' key is used as before. A configured key that is too short is
/// ignored (never a silent downgrade to a weak key) and the database key applies. The key is never logged or returned.
/// </summary>
public class SigningKeyProvider(IConfiguration configuration, ISysConfigRepository sysConfig)
{
    public const string ConfigurationName = "Jwt:SigningKey";

    /// <summary>The usable signing key, or null when neither source has one.</summary>
    public async Task<string?> GetAsync()
    {
        var configured = configuration[ConfigurationName];
        if (JwtTokenService.IsUsableKey(configured)) return configured;

        var stored = await sysConfig.GetSymmetricSecurityKeyAsync();
        return JwtTokenService.IsUsableKey(stored) ? stored : null;
    }
}
