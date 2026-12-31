using Npgsql;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// No sign-in token, email address, name or user id reaches a log, a trace or a count (#568). With
/// KERBSCOPE_TEST_DATABASE the cars are kept in PostgreSQL, so what the database code writes is searched too.
/// </summary>
public sealed partial class NoPlateInLogsTests
{
    private const string Person = "zzperson4b1e";

    [Theory]
    [InlineData("grpc", KeyListAnswer.Keys)]
    [InlineData("http/protobuf", KeyListAnswer.Keys)]
    [InlineData("http/protobuf", KeyListAnswer.Error)]
    [InlineData("http/protobuf", KeyListAnswer.NotJson)]
    public async Task ASignInToken_LeavesNothingInLogsTracesOrAnswers(string protocol, KeyListAnswer answer)
    {
        await using var neon = await StandInForNeon.StartAsync();
        neon.Gives = answer;
        var good = neon.Token(Person);
        // The user id is in all of them, also where a library could write it.
        string[] tokens =
        [
            good, .. SignInTokenTests.BadTokens.Values.Select(make => make(neon)),
            neon.Token(Person, key: StandInForNeon.NewKey(), keyId: Person),
            neon.Token(Person, algorithm: Person),
            neon.Token(Person, change: claims => claims["iss"] = $"https://{Person}.example.com"),
            neon.Token(Person, change: claims => claims["aud"] = Person),
            neon.Token(Person, change: claims => claims["exp"] = StandInForNeon.At(-300)),
            neon.Token(Person, change: claims => claims["exp"] = Person),
            neon.Token(Person, change: claims => claims["sub"] = $"{Person} {Person}")
        ];
        await using var schema = await TestSchema.MakeAsync();
        var answers = new List<string>();
        const string refused = "A sign-in token was refused";
        var isRead = answer == KeyListAnswer.Keys;

        var sent = await RunAsync(new Dictionary<string, string>
        {
            ["NeonAuth:BaseUrl"] = neon.AuthAddress,
            ["ConnectionStrings:kerbscope"] = schema.ConnectionString,
            ["VisitorLimits:Burst"] = "1000",
            // Settings that a server can have. None of them may bring back the library's own lines about a token.
            [$"Logging:{typeof(LogLines).FullName}:LogLevel:Default"] = "Trace",
            ["Logging:Console:LogLevel:Default"] = "Trace",
            ["Logging:OpenTelemetry:LogLevel:Default"] = "Trace",
            ["Logging:LogLevel:Microsoft.AspNetCore.Authentication.JwtBearer"] = "Trace"
        }, async factory =>
        {
            using var client = factory.CreateClient();
            foreach (var token in tokens.Concat(tokens))
            {
                foreach (var path in (string[])["/v1/cases/save-car", "/v1/cases/list", "/v1/vehicles/audit"])
                {
                    using var request = new HttpRequestMessage(path.EndsWith("list", StringComparison.Ordinal) ? HttpMethod.Get : HttpMethod.Post, path);
                    if (request.Method == HttpMethod.Post)
                    {
                        request.Content = JsonContent.Create(new { registrationNumber = "YP17 KRI" });
                    }

                    request.Headers.TryAddWithoutValidation("Authorization", $"Bearer {token}");
                    using var response = await client.SendAsync(request);
                    answers.Add($"{response.Headers} {await response.Content.ReadAsStringAsync()}");
                    if (token == good && isRead)
                    {
                        response.EnsureSuccessStatusCode();
                    }
                }
            }
        }, new Awaited(["/v1/cases/list", "jwks.json"], [refused], [RequestMetric]), protocol);

        string[] secrets =
        [
            Person, "@example.com", "Made Up", "person-1",
            .. tokens.SelectMany(token => token.Split('.')).Where(part => part.Length > 10)
        ];
        foreach (var text in (string[])[sent.Logs, sent.OtlpLogs, sent.OtlpTraces, sent.OtlpMetrics, .. answers])
        {
            Assert.DoesNotContain(secrets, secret => text.Contains(secret, StringComparison.OrdinalIgnoreCase));
        }

        // Each kind has one line, however often it comes.
        var lines = sent.Logs.Split('\n').Where(line => line.Contains(refused, StringComparison.Ordinal))
            .Select(line => line.Split('(', ')')[1]).ToList();
        Assert.Equal(lines.Distinct().Count(), lines.Count);
        if (isRead)
        {
            Assert.Contains("SecurityTokenExpiredException", lines);
            Assert.Contains("NoUsableUserId", lines);
            Assert.Contains("NotASignedInPerson", lines);
        }
        else
        {
            Assert.Single(sent.Logs.Split('\n'), line => line.Contains("Neon's key list could not be read", StringComparison.Ordinal));
        }
    }

    /// <summary>A schema of its own in the test database, or nothing when there is no database.</summary>
    private sealed class TestSchema(string? database, string name) : IAsyncDisposable
    {
        public string ConnectionString => database is null
            ? string.Empty
            : new NpgsqlConnectionStringBuilder(database) { SearchPath = name }.ConnectionString;

        public static async Task<TestSchema> MakeAsync()
        {
            var database = Environment.GetEnvironmentVariable("KERBSCOPE_TEST_DATABASE");
            var schema = new TestSchema(string.IsNullOrEmpty(database) ? null : database, $"tokens_{Guid.NewGuid():N}");
            await schema.RunAsync("CREATE SCHEMA");
            return schema;
        }

        private async Task RunAsync(string statement, string ending = "")
        {
            if (database is null)
            {
                return;
            }

            await using var source = NpgsqlDataSource.Create(database);
#pragma warning disable CA2100 // The name is made in this file.
            await using var command = source.CreateCommand($"{statement} {name} {ending}");
#pragma warning restore CA2100
            await command.ExecuteNonQueryAsync();
        }

        public async ValueTask DisposeAsync() => await RunAsync("DROP SCHEMA", "CASCADE");
    }
}
