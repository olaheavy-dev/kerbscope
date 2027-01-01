var builder = DistributedApplication.CreateBuilder(args);

var postgres = builder.AddPostgres("postgres")
    .WithImage("pgvector/pgvector", "pg17")
    .WithDataVolume("kerbscope-pgdata");

var kerbscopeDb = postgres.AddDatabase("kerbscope");

var api = builder.AddDotnetProject("api", "../Kerbscope.Api/Kerbscope.Api.csproj")
    .WithReference(kerbscopeDb)
    .WaitFor(kerbscopeDb);

// Runs `next dev`, as `make dev-frontend` does, after an install from the lock file and with the address of the API filled in.
builder.AddNextJsApp("web", "../../../frontend")
    .WithPnpm(installArgs: ["--frozen-lockfile"])
    .WithEndpoint("http", endpoint => endpoint.Port = 3000)
    .WithEnvironment("API_BASE_URL", api.GetEndpoint("http"))
    // The pages send their traces this way only (frontend/src/lib/telemetry.ts).
    .WithOtlpExporter(OtlpProtocol.HttpProtobuf)
    .WaitFor(api);

builder.Build().Run();
