var builder = DistributedApplication.CreateBuilder(args);

var postgres = builder.AddPostgres("postgres")
    .WithImage("pgvector/pgvector", "pg17")
    .WithDataVolume("kerbside-pgdata");

var kerbsideDb = postgres.AddDatabase("kerbside");

builder.AddDotnetProject("api", "../Kerbside.Api/Kerbside.Api.csproj")
    .WithReference(kerbsideDb)
    .WaitFor(kerbsideDb);

builder.Build().Run();
