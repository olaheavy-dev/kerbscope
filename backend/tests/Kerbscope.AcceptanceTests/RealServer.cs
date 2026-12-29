using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Kerbscope.AcceptanceTests;

internal static class RealServer
{
    /// <summary>
    /// For a test that needs a real connection, or the limit on a body: the test server has neither. It takes any
    /// free port. UseKestrel(0) does not, for a factory from WithWebHostBuilder: that one takes port 5000, so two
    /// runs at the same time stopped each other.
    /// </summary>
    public static void UseRealServer(this WebApplicationFactory<Program> factory) =>
        factory.UseKestrel(options => options.Listen(IPAddress.Loopback, 0));
}
