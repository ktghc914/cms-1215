using CMS.API.Auditing;
using CMS.API.Data;
using CMS.API.Errors;
using CMS.API.Repositories;
using CMS.API.Security;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// Don't advertise the server software in a "Server" response header (audit S-12).
builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);

// Dapper type handlers for SQL date / time columns
SqlMapper.AddTypeHandler(new DateOnlyTypeHandler());
SqlMapper.AddTypeHandler(new TimeOnlyTypeHandler());

builder.Services.AddSingleton<IDbConnectionFactory, SqlConnectionFactory>();
builder.Services.AddScoped<IAppRoleRepository, AppRoleRepository>();
builder.Services.AddScoped<IAppUserRepository, AppUserRepository>();
builder.Services.AddScoped<ISysConfigRepository, SysConfigRepository>();
builder.Services.AddScoped<SigningKeyProvider>();
builder.Services.AddScoped<IAuthRepository, AuthRepository>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<LoginThrottle>();
builder.Services.AddScoped<IPublishStatusRepository, PublishStatusRepository>();
builder.Services.AddScoped<IPartnerRepository, PartnerRepository>();
builder.Services.AddScoped<ICourseGroupRepository, CourseGroupRepository>();
builder.Services.AddScoped<ICourseRepository, CourseRepository>();
builder.Services.AddScoped<IFeaturedPromoItemRepository, FeaturedPromoItemRepository>();
builder.Services.AddScoped<ILookupRepository, LookupRepository>();
builder.Services.AddScoped<IMenuRepository, MenuRepository>();
builder.Services.AddScoped<IMenuGroupRepository, MenuGroupRepository>();
builder.Services.AddScoped<IMenuItemRepository, MenuItemRepository>();
builder.Services.AddScoped<IMenuAuthorizationRepository, MenuAuthorizationRepository>();
builder.Services.AddScoped<ITokenUsageRepository, TokenUsageRepository>();

// Row audit: repositories call IRowAuditWriter after Insert / Update / Delete; UserName comes from the request's JWT.
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<IRowAuditRepository, RowAuditRepository>();
builder.Services.AddScoped<IRowAuditWriter, RowAuditWriter>();

// JWT bearer auth: every controller requires a signed-in user except AuthController ([AllowAnonymous]).
builder.Services.AddCmsJwtBearer();
// Default AND fallback policy: signed in, and a restricted token (pwd_change) only reaches [AllowRestrictedToken] actions.
// The fallback means a new endpoint is blocked for restricted tokens by default (ADR 0002).
builder.Services.AddSingleton<IAuthorizationHandler, FullTokenOrAllowedEndpointHandler>();
builder.Services.AddAuthorization(options =>
{
    var policy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser()
        .AddRequirements(new FullTokenOrAllowedEndpointRequirement()).Build();
    options.DefaultPolicy = policy;
    options.FallbackPolicy = policy;
});

// Unhandled exceptions -> logged + one generic 500 ProblemDetails (see UnhandledExceptionHandler).
builder.Services.AddExceptionHandler<UnhandledExceptionHandler>();

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    // "Authorize" button in /swagger: paste the accessToken from POST /api/Auth/login.
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        Description = "accessToken from POST /api/Auth/login",
    });
    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        [new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } }] = [],
    });
});

const string LocalhostCors = "Localhost";
builder.Services.AddCors(options => options.AddPolicy(LocalhostCors, policy => policy
    .SetIsOriginAllowed(origin => Uri.TryCreate(origin, UriKind.Absolute, out var uri) && uri.IsLoopback)
    .AllowAnyHeader()
    .AllowAnyMethod()));

var app = builder.Build();

// Response hardening headers on every response, errors and 401/403 included (audit S-12).
app.UseMiddleware<SecurityHeadersMiddleware>();

// Outermost, so it catches whatever any later middleware, controller or repository throws.
// The empty fallback pipeline only satisfies UseExceptionHandler; UnhandledExceptionHandler always handles.
app.UseExceptionHandler(_ => { });

// Transport security outside development: tell browsers to stay on HTTPS and send plain-HTTP requests there (audit S-07).
// Local development runs on plain http://localhost, so it is left alone.
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

// The API description and test UI are for development only; other environments don't expose them (audit S-12).
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();   // served at /swagger
}

app.UseCors(LocalhostCors);   // before auth, so preflights succeed and 401s carry CORS headers
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers().RequireAuthorization();   // global; AuthController opts out with [AllowAnonymous]

await app.RunAsync();

// Exposed for WebApplicationFactory in CMS.API.Tests
public partial class Program;
