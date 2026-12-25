var builder = DistributedApplication.CreateBuilder(args);

var postgres = builder.AddPostgres("postgres")
    .WithImage("pgvector/pgvector", "pg17")
    .WithDataVolume("kerbscope-pgdata");

var kerbscopeDb = postgres.AddDatabase("kerbscope");

builder.AddDotnetProject("api", "../Kerbscope.Api/Kerbscope.Api.csproj")
    .WithReference(kerbscopeDb)
    .WaitFor(kerbscopeDb);

builder.Build().Run();
