using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Kerbscope.Api;

/// <summary>
/// The default scheme: nobody is signed in, so whatever asks for the default refuses every call with 401. That is /mcp,
/// which has no sign-in yet. The calls about saved cars ask <see cref="SignIn"/> instead (#568).
/// </summary>
public sealed class NoSignInYet(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync() => Task.FromResult(AuthenticateResult.NoResult());
}
