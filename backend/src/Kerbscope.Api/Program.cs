using Kerbscope.Api;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Microsoft.Extensions.AI;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;
using Kerbscope.Core.SimilarCars;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Kerbscope.MCP;
using Microsoft.AspNetCore.Authentication;

// The argument itself is not printed: it could be a connection string, typed in the wrong place.
if (DatabaseStep.HasUnknownArgument(args))
{
    await Console.Error.WriteLineAsync(
        "Kerbscope could not read its arguments. The commands are \"migrate\", \"ingest\", " +
        "\"ingest --only passages\", \"ingest --only recall-card\" and \"ingest --recalls-file <path> --downloaded-on <yyyy-MM-dd>\". " +
        "Settings are given as --name value or name=value.");
    Environment.ExitCode = 2;
    return;
}

// Load git-ignored backend/.env for local development before ASP.NET Core builds configuration.
var aspnetEnv = Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT");
if (string.IsNullOrEmpty(aspnetEnv) || string.Equals(aspnetEnv, "Development", StringComparison.OrdinalIgnoreCase))
{
    var cwd = Directory.GetCurrentDirectory();
    DotEnvLoader.LoadIfPresent(Path.Combine(cwd, ".env"));
    DotEnvLoader.LoadIfPresent(Path.GetFullPath(Path.Combine(cwd, "..", "..", ".env")));
}

var builder = WebApplication.CreateBuilder(args);

// Keys as files, the way a container gets secrets: the file name is the setting and the text is its value (#273).
// Added last, so a file wins over the environment. The provider removes one line break of this system only, so on
// Linux a Windows line ending leaves a "\r": the options that hold a key trim it.
builder.Configuration.AddKeyPerFile(SecretsFolder.From(builder.Configuration["SecretsDirectory"]), optional: true);

// "Kerbscope.Api migrate" makes the tables before a release, and ends. No web server starts (#256).
if (args is ["migrate"])
{
    Environment.ExitCode = await DatabaseStep.MigrateCommandAsync(builder.Configuration);
    return;
}

if (IngestStep.Read(args) is { } ingest)
{
    Environment.ExitCode = await IngestStep.RunAsync(ingest, builder.Configuration, Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));
    return;
}

builder.AddServiceDefaults();
builder.AddBodyLimit();
builder.AddLangfuse();
builder.Services.AddOpenApi();
builder.Services.AddExceptionHandler<UnexpectedErrors>();
// In development too, a request that cannot be read gets the plain 400 that production gives.
builder.Services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = false);
builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false)));

var dvlaOptions = new DvlaVesOptions();
builder.Configuration.GetSection(DvlaVesOptions.SectionName).Bind(dvlaOptions);
var dvsaOptions = new DvsaMotOptions();
builder.Configuration.GetSection(DvsaMotOptions.SectionName).Bind(dvsaOptions);

builder.Services.AddSingleton(dvlaOptions);
builder.Services.AddSingleton(dvsaOptions);
builder.Services.AddSingleton<MockVehicleDataProvider>();
builder.Services.AddSingleton<IVehicleResponseCache, InMemoryVehicleResponseCache>();
builder.Services.AddSingleton(typeof(SharedLookups<>));

// Use mock fixtures only when neither live provider is configured; never silently mix live and mock data.
var anyLiveConfigured = dvlaOptions.IsConfigured || dvsaOptions.IsConfigured;

// Made-up cars are for our own testing. Any other server stops at once, so nobody takes one for a real car (#314).
if (!IsOurTesting(builder.Environment))
{
    if (!anyLiveConfigured)
    {
        throw new InvalidOperationException(
            "Kerbscope has no key for DVLA or DVSA, so it could show only made-up cars. Those are for testing. " +
            "Set DvlaVes__ProductionApiKey with DvlaVes__Environment as production, and " +
            "DvsaMot__ApiKey, DvsaMot__ClientId, DvsaMot__ClientSecret and DvsaMot__TokenUrl.");
    }

    if (dvlaOptions is { IsConfigured: true, UsesTestCars: true })
    {
        throw new InvalidOperationException(
            "Kerbscope is set to DVLA's test service, which has test cars only. Set DvlaVes__Environment to production, and check DvlaVes__BaseUrl and DvlaVes__ProductionBaseUrl.");
    }

    if (!dvlaOptions.IsConfigured)
    {
        throw new InvalidOperationException("Set DvlaVes__ProductionApiKey before starting the live server.");
    }

    if (dvsaOptions.MissingSetting is { } missing)
    {
        throw new InvalidOperationException($"Set {missing} before starting the live server.");
    }
}

if (dvlaOptions.IsConfigured)
{
    builder.Services.AddHttpClient<LiveDvlaVesClient>(client =>
    {
        client.BaseAddress = new Uri(dvlaOptions.EffectiveBaseUrl);
    })
    .UseProviderRetry()
    // DVLA allows 2 requests a second for all our visitors together (issue #256).
    .UseProviderTurns("DVLA", perSecond: 2);
    builder.Services.AddTransient<IDvlaVesClient>(sp =>
        new CachingDvlaVesClient(
            sp.GetRequiredService<LiveDvlaVesClient>(),
            sp.GetRequiredService<IVehicleResponseCache>(),
            sp.GetRequiredService<TimeProvider>(),
            sp.GetRequiredService<SharedLookups<DvlaVehicleRecord>>(),
            sp.GetRequiredService<ILookupCount>()));
}
else if (anyLiveConfigured)
{
    builder.Services.AddSingleton<IDvlaVesClient, UnconfiguredDvlaVesClient>();
}
else
{
    builder.Services.AddSingleton<IDvlaVesClient>(sp => sp.GetRequiredService<MockVehicleDataProvider>());
}

if (dvsaOptions.IsConfigured)
{
    builder.Services.AddHttpClient<DvsaOAuthTokenProvider>().UseProviderRetry();
    builder.Services.AddSingleton(sp =>
        new DvsaOAuthTokenProvider(
            sp.GetRequiredService<IHttpClientFactory>().CreateClient(nameof(DvsaOAuthTokenProvider)),
            dvsaOptions,
            sp.GetRequiredService<TimeProvider>(),
            sp.GetRequiredService<ILogger<DvsaOAuthTokenProvider>>()));
    builder.Services.AddHttpClient<LiveDvsaMotClient>(client =>
    {
        client.BaseAddress = new Uri(dvsaOptions.BaseUrl);
    })
    .UseProviderRetry()
    // DVSA allows 15 a second on average but bursts of only 10, so 10 a second keeps both rules.
    .UseProviderTurns("DVSA", perSecond: 10)
    // Remove default HttpClientFactory loggers so DVSA v6 registration path segments are never written to HTTP logs or OpenTelemetry log scopes.
    .RemoveAllLoggers();
    builder.Services.AddTransient<IDvsaMotClient>(sp =>
        new CachingDvsaMotClient(
            sp.GetRequiredService<LiveDvsaMotClient>(),
            sp.GetRequiredService<IVehicleResponseCache>(),
            sp.GetRequiredService<TimeProvider>(),
            sp.GetRequiredService<SharedLookups<DvsaMotProfile>>(),
            sp.GetRequiredService<ILookupCount>()));
}
else if (anyLiveConfigured)
{
    builder.Services.AddSingleton<IDvsaMotClient, UnconfiguredDvsaMotClient>();
}
else
{
    builder.Services.AddSingleton<IDvsaMotClient>(sp => sp.GetRequiredService<MockVehicleDataProvider>());
}

// Real counts of DVSA's open results, with no car in them, so the made-up cars use them too. The newest year counts.
// They are read now, so a missing or broken file stops a new release at once and not at the first car check.
builder.Services.AddSingleton(ReadSimilarCars());

static SimilarCarsTable ReadSimilarCars()
{
    var newest = Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "data", "similar-cars"), "*.csv").Max(StringComparer.Ordinal)!;
    using var text = File.OpenText(newest);
    return SimilarCarsTable.Read(text, int.Parse(Path.GetFileNameWithoutExtension(newest), CultureInfo.InvariantCulture));
}

// The ingestion job stores DVSA's file. A real car must never be looked up in the sample.
if (anyLiveConfigured)
{
    builder.Services.AddSingleton(sp => new LoadedRecallFile(
        DatabaseStep.ConnectionString(builder.Configuration), sp.GetRequiredService<ILogger<LoadedRecallFile>>()));
    builder.Services.AddSingleton<IModelRecalls>(sp => sp.GetRequiredService<LoadedRecallFile>());
    builder.Services.AddHostedService<RecallFileUpdates>();
}
else
{
    builder.Services.AddSingleton<IModelRecalls>(_ =>
        new SampleModelRecalls(Path.Combine(AppContext.BaseDirectory, "data", "recalls", "sample.csv")));
}

builder.Services.AddSingleton(_ => new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed")));
builder.Services.AddSingleton<IRagKnowledgeStore>(sp => sp.GetRequiredService<SeedCorpusKnowledgeStore>());

var postgresConnectionString = DatabaseStep.ConnectionString(builder.Configuration);
var savedLimits = builder.Configuration.GetSection(SavedLimits.SectionName).Get<SavedLimits>() ?? new SavedLimits();
savedLimits.Validate();
builder.Services.AddSingleton(savedLimits);

if (!string.IsNullOrWhiteSpace(postgresConnectionString))
{
    builder.Services.AddSingleton<IVehicleCaseMemoryStore>(sp =>
        new PostgresVehicleCaseMemoryStore(postgresConnectionString)
        {
            Limits = savedLimits,
            Clock = sp.GetRequiredService<TimeProvider>()
        });
}
else
{
    builder.Services.AddSingleton<IVehicleCaseMemoryStore>(sp =>
        new InMemoryVehicleCaseMemoryStore
        {
            Limits = savedLimits,
            Clock = sp.GetRequiredService<TimeProvider>()
        });
}

builder.AddAnswerRatings(postgresConnectionString, IsOurTesting(builder.Environment));

var mcpOptions = McpOptions.BindFrom(builder.Configuration);
mcpOptions.Validate();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(mcpOptions);
builder.Services.AddScoped<UkVehicleDataMcpTools>();
builder.Services.AddScoped<CarVerifierMcpTools>();
builder.Services.AddSingleton<KerbscopeMcpResources>();

var harnessOptions = AgentHarnessOptions.BindFrom(builder.Configuration);
harnessOptions.Validate();
var multiAgentOptions = MultiAgentOptions.BindFrom(builder.Configuration);
multiAgentOptions.Validate();
var llmOptions = new LlmOptions();
builder.Configuration.GetSection(LlmOptions.SectionName).Bind(llmOptions);

builder.AddVisitorLimits();
builder.Services.AddSingleton<SaveSeals>();
builder.Services.AddSingleton(harnessOptions);
builder.Services.AddSingleton(multiAgentOptions);
builder.Services.AddSingleton(llmOptions);
var searchesByMeaning = builder.AddGuideSearch(postgresConnectionString);
if (llmOptions.IsAnthropicConfigured || searchesByMeaning)
{
    llmOptions.Validate();
    if (!string.IsNullOrWhiteSpace(postgresConnectionString))
    {
        builder.Services.AddSingleton<IAiSpendStore>(_ => new PostgresAiSpendStore(postgresConnectionString));
    }
    else if (IsOurTesting(builder.Environment))
    {
        builder.Services.AddSingleton<IAiSpendStore, InMemoryAiSpendStore>();
    }
    else
    {
        throw new InvalidOperationException(
            "Kerbscope has a key for the AI but no database, so a restart would forget what the AI has cost today. " +
            "Set ConnectionStrings__kerbscope, or take away Llm__ApiKey to run without the AI.");
    }

    builder.Services.AddSingleton<AiDailyLimit>();
}

if (llmOptions.IsAnthropicConfigured)
{
    var anthropic = builder.Services.AddHttpClient<AnthropicChatClient>(client =>
    {
        client.BaseAddress = new Uri(llmOptions.BaseUrl);
        client.Timeout = TimeSpan.FromSeconds(Math.Max(10, harnessOptions.MaximumRunDurationSeconds));
    })
    .RemoveAllLoggers();
    MeteredChatClient Metered(IServiceProvider sp, IChatClient client) => new(
        client,
        sp.GetRequiredService<AiDailyLimit>(),
        llmOptions,
        sp.GetRequiredService<TimeProvider>(),
        sp.GetRequiredService<ILogger<MeteredChatClient>>(),
        sp.GetRequiredService<IPaidQuestionCount>(),
        sp.GetService<AiCallRecords>());
    builder.Services.AddScoped<IChatClient>(sp => Metered(sp, sp.GetRequiredService<AnthropicChatClient>()));
#pragma warning disable EXTEXP0001 // For evaluation only. Without it, the shared retries send a call that the daily limit does not see (#709).
    if (harnessOptions.ChooseWith != ChooseFactsWith.Steps)
    {
        anthropic.RemoveAllResilienceHandlers();
    }

    if (harnessOptions.ChooseWith == ChooseFactsWith.Agent)
    {
        builder.Services.AddHttpClient<AnthropicToolClient>(client => client.Timeout = Timeout.InfiniteTimeSpan)
            .RemoveAllResilienceHandlers()
            .RemoveAllLoggers();
    }
#pragma warning restore EXTEXP0001

    if (harnessOptions.ChooseWith != ChooseFactsWith.Steps)
    {
        builder.Services.AddScoped(sp => FactFinder.For(
            harnessOptions.ChooseWith,
            harnessOptions.ChooseWith == ChooseFactsWith.Agent
                ? Metered(sp, sp.GetRequiredService<AnthropicToolClient>())
                : sp.GetRequiredService<IChatClient>(),
            sp.GetRequiredService<UkVehicleDataMcpTools>(),
            llmOptions,
            sp.GetRequiredService<ILoggerFactory>())!);
    }
}
builder.Services.AddSingleton<IAgentRunObserver, LoggingAgentRunObserver>();
builder.Services.AddScoped<KerbscopeAgentHarness>();
builder.Services.AddScoped<IKerbscopeAgentHarness>(sp => sp.GetRequiredService<KerbscopeAgentHarness>());
builder.Services.AddScoped(sp => new SpecialistChooser(
    multiAgentOptions,
    harnessOptions,
    sp.GetService<IChatClient>(),
    llmOptions,
    sp.GetService<ILogger<SpecialistChooser>>()));
builder.Services.AddScoped<KerbscopeMultiAgentOrchestrator>();

if (mcpOptions.Enabled)
{
    builder.Services.AddMcpServer()
        .WithHttpTransport()
        .WithTools(McpServerToolRegistry.BuildAllowedTools(mcpOptions))
        .WithResources<KerbscopeMcpResources>()
        .WithRequestFilters(filters => filters
            .AddCallToolFilter(UnexpectedErrors.InMcpTools)
            .AddReadResourceFilter(UnexpectedErrors.InMcpResources));
    // The library logs what a caller sent, such as an unknown tool's name, and that can hold a plate.
    builder.Logging.AddFilter("ModelContextProtocol", LogLevel.None);
}

// /mcp is for our own testing (#272). Elsewhere it is off, unless Mcp__EndpointEnabled says true, and then it
// asks for sign-in. Mcp__Enabled is about the tools themselves, which our own assistant runs inside the server.
var mcpNeedsSignIn = !IsOurTesting(builder.Environment);
var mcpEndpointOn = mcpOptions.Enabled &&
    (bool.TryParse(builder.Configuration["Mcp:EndpointEnabled"], out var askedFor) ? askedFor : !mcpNeedsSignIn);
var mcpAsksForSignIn = mcpEndpointOn && mcpNeedsSignIn;
var signInIsOn = SignIn.AddTo(builder, IsOurTesting(builder.Environment));
if (signInIsOn || mcpAsksForSignIn)
{
    // The default scheme runs on every call, so it is the one that does nothing (#568). A sign-in token is read only
    // where SignIn is asked. /mcp uses the default, so a token does not open it.
    builder.Services.AddAuthentication(nameof(NoSignInYet))
        .AddScheme<AuthenticationSchemeOptions, NoSignInYet>(nameof(NoSignInYet), configureOptions: null);
}

if (mcpAsksForSignIn)
{
    builder.Services.AddAuthorization();
}

var app = builder.Build();
app.StartLangfuse();

if (!string.IsNullOrWhiteSpace(postgresConnectionString))
{
    await DatabaseStep.CheckAtStartAsync(postgresConnectionString, IsOurTesting(app.Environment), app.Logger);
}

// UnexpectedErrors handles every error, so the fallback that this needs does nothing. AddProblemDetails would
// also work, but it adds the JSON reader's own text to a 400, and the page would show that to people.
app.UseExceptionHandler(new ExceptionHandlerOptions { ExceptionHandler = _ => Task.CompletedTask });

app.MapDefaultEndpoints();
// What a person saved must not stay in a browser or a cache. Here, so it holds for every status, also for one that
// comes before the endpoint runs.
app.Use((context, next) =>
{
    if (context.GetEndpoint()?.Metadata.GetMetadata<NotKept>() is not null)
    {
        context.Response.OnStarting(() =>
        {
            context.Response.Headers.CacheControl = "no-store";
            return Task.CompletedTask;
        });
    }

    return next(context);
});
app.UseRateLimiter();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.MapGet("/health/live", (DvlaVesOptions dvla, DvsaMotOptions dvsa) =>
{
    var anyLive = dvla.IsConfigured || dvsa.IsConfigured;
    return Results.Ok(new
    {
        status = "ok",
        service = "kerbscope-api",
        providers = new
        {
            dvla = dvla.IsConfigured ? (dvla.UsesTestCars ? "live-uat" : "live-production") : (anyLive ? "unconfigured" : "mock"),
            dvsa = dvsa.IsConfigured ? "live" : (anyLive ? "unconfigured" : "mock")
        }
    });
}).WithName("HealthLive");

// Empty when a real service is set up, so the page never offers a made-up car next to real records.
app.MapGet("/v1/vehicles/sample-cars", (DvlaVesOptions dvla, DvsaMotOptions dvsa) =>
    TypedResults.Ok(new SampleCarsResponse(dvla.IsConfigured || dvsa.IsConfigured ? [] : MockVehicleDataProvider.SamplePlates)))
    .WithName("SampleCars");

// Registration numbers are passed in the POST body (never in URLs) to match DVLA privacy rules.
app.MapPost("/v1/vehicles/audit", async (
    HttpContext httpContext,
    VehicleAuditRequest req,
    IDvlaVesClient dvla,
    IDvsaMotClient dvsa,
    DvlaVesOptions dvlaOpts,
    DvsaMotOptions dvsaOpts,
    IModelRecalls recalls,
    SimilarCarsTable similarCars,
    TimeProvider clock,
    CancellationToken ct) =>
{
    var (car, refusal) = await CarLookup.CheckAsync(httpContext, req, dvla, dvsa, dvlaOpts, dvsaOpts, ct);
    if (car is null)
    {
        return refusal!;
    }

    var (vehicle, motProfile) = (car.Vehicle, car.MotProfile);
    var motHistory = motProfile?.Tests ?? [];

    // An empty history can mean no tests or that nothing was read, so the page is told which.
    return Results.Ok(new VehicleAuditResponse(
        vehicle, motHistory, motProfile is not null, motProfile?.Recall,
        recalls.Find(vehicle), similarCars.Find(vehicle, motProfile), car.Verification, car.Provenance,
        motHistory.Count == 0
            ? FirstMotDate.Check(
                motProfile?.MotTestDueDate, vehicle.MonthOfFirstRegistration, vehicle.YearOfManufacture, JevVerifiers.GetUkToday(clock))
            : null));
}).WithName("AuditVehicle")
    .WithMetadata(new VisitorLimit(VisitorAction.CarCheck))
    .Produces<VehicleAuditResponse>();

app.MapPost("/v1/verifiers/quote-math", (IReadOnlyList<QuoteLineItem> items) =>
    Results.Ok(JevVerifiers.VerifyQuoteMath(items)))
    .WithName("VerifyQuoteMath")
    .WithMetadata(BodyLimits.Quote);

app.MapPost("/v1/verifiers/quote-check", (QuoteCheckRequest req) =>
    QuoteCheck.Problem(req) is { } problem
        ? Results.BadRequest(new { error = problem })
        : Results.Ok(QuoteCheck.Check(req)))
    .WithName("CheckQuote")
    .WithMetadata(BodyLimits.Quote)
    .Produces<QuoteCheckReport>();

// The typed figures are not saved, logged or traced (#156).
app.MapPost("/v1/finance/check", (FinanceCheckRequest req) =>
{
    var problems = FinanceCheck.Problems(req);
    return problems.Count > 0
        ? Results.ValidationProblem(problems.ToDictionary())
        : Results.Ok(JevVerifiers.VerifyPcpDeal(req));
}).WithName("CheckFinance")
    .Produces<FinanceCheckReport>()
    .ProducesValidationProblem();

app.MapPost("/v1/verifiers/cra-window", (CraCheckRequest req, TimeProvider timeProvider) =>
{
    var today = JevVerifiers.GetUkToday(timeProvider);
    if (ValidateCraInput(req.PurchaseDate, req.FaultReportedDate, today, req.CashPriceGbp) is { } problem)
    {
        return problem;
    }

    return Results.Ok(JevVerifiers.VerifyCraEligibility(
        req.PurchaseDate, req.FaultReportedDate, req.SellerType, req.PaymentMethod, today, req.CashPriceGbp));
}).WithName("VerifyCraEligibility")
    .Produces<CraEligibilityReport>()
    .ProducesValidationProblem();

app.MapPost("/v1/knowledge/search", async (
    RagSearchRequest req,
    IRagKnowledgeStore knowledgeStore,
    CancellationToken ct) =>
{
    var errors = new Dictionary<string, string[]>();
    if (string.IsNullOrWhiteSpace(req.Query))
    {
        errors[nameof(req.Query)] = ["A search query is required."];
    }

    if (req.TopK is < 1 or > 20)
    {
        errors[nameof(req.TopK)] = ["TopK must be between 1 and 20."];
    }

    if (errors.Count > 0)
    {
        return Results.ValidationProblem(errors);
    }

    var hits = await knowledgeStore.SearchAsync(req, ct);
    return Results.Ok(new
    {
        query = req.Query,
        totalChunksIndexed = knowledgeStore.ChunkCount,
        hits = hits.Select(h => new
        {
            sectionRef = h.Chunk.SectionRef,
            collection = h.Chunk.Collection,
            title = h.Chunk.Title,
            content = PassageWords.WithoutMarkdown(h.Chunk.Content),
            where = h.Chunk.Where is { } where ? PassageWords.WithoutMarkdown(where) : null,
            score = h.Score,
            lexicalRank = h.LexicalRank,
            semanticRank = h.SemanticRank,
            citation = h.Citation
        })
    });
}).WithName("SearchKnowledge");

app.MapGet("/v1/mcp/status", (McpOptions options) => Results.Ok(new
{
    Enabled = mcpEndpointOn,
    endpoint = "/mcp",
    transport = "Streamable HTTP",
    protocol = "MCP",
    capabilitiesResource = "kerbscope://capabilities",
    allowedTools = options.AllowedTools
})).WithName("McpStatus");

app.MapGet("/v1/assistant/harness", (AgentHarnessOptions harness, McpOptions mcp, LlmOptions llm) => Results.Ok(new
{
    harness.Enabled,
    harness.MaximumRunDurationSeconds,
    harness.MaximumConversationMessages,
    harness.MaximumAvailableTools,
    harness.MaximumToolIterations,
    mcpEnabled = mcp.Enabled,
    mcpAllowedTools = mcp.AllowedTools,
    llmConfigured = llm.IsAnthropicConfigured,
    llmProvider = llm.IsAnthropicConfigured ? llm.Provider : "deterministic-fallback",
    llmModel = llm.IsAnthropicConfigured ? llm.Model : null
})).WithName("AssistantHarness");

app.MapGet("/v1/assistant/agents", (MultiAgentOptions multiAgent, KerbscopeAgentHarness harness) => Results.Ok(new
{
    multiAgent.Enabled,
    multiAgent.OrchestratorName,
    multiAgent.MaximumHandoffs,
    specialists = KerbscopeAgentCatalog.All.Select(agent => new
    {
        agent.Id,
        agent.Name,
        agent.Role,
        effectiveTools = harness.ResolveEffectiveTools(agent)
    })
})).WithName("AssistantAgents");

app.MapPost("/v1/assistant/run", async (
    AgentRunRequest req,
    KerbscopeMultiAgentOrchestrator orchestrator,
    SaveSeals seals,
    TimeProvider timeProvider,
    CancellationToken ct) =>
{
    if (ValidateMessage(req.Message) is { } badMessage)
    {
        return badMessage;
    }

    if (ValidateHistory(req.History) is { } badHistory)
    {
        return badHistory;
    }

    if (req.CraInput is { } cra &&
        ValidateCraInput(cra.PurchaseDate, cra.FaultReportedDate, JevVerifiers.GetUkToday(timeProvider), cra.CashPriceGbp) is { } problem)
    {
        return problem;
    }

    var result = await orchestrator.RunAsync(req, cancellationToken: ct);
    return Results.Ok(seals.Seal(req, result));
}).WithName("RunAssistant").WithMetadata(new VisitorLimit(VisitorAction.Question), BodyLimits.Question)
    .Produces<AgentRunResult>();

var sseJsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web);
sseJsonOptions.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false));

app.MapPost("/v1/assistant/stream", async (
    HttpContext httpContext,
    AgentRunRequest req,
    KerbscopeMultiAgentOrchestrator orchestrator,
    SaveSeals seals,
    TimeProvider timeProvider,
    CancellationToken ct) =>
{
    if (ValidateMessage(req.Message) is { } badMessage)
    {
        return badMessage;
    }

    if (ValidateHistory(req.History) is { } badHistory)
    {
        return badHistory;
    }

    if (req.CraInput is { } cra &&
        ValidateCraInput(cra.PurchaseDate, cra.FaultReportedDate, JevVerifiers.GetUkToday(timeProvider), cra.CashPriceGbp) is { } problem)
    {
        return problem;
    }

    httpContext.Response.StatusCode = StatusCodes.Status200OK;
    httpContext.Response.ContentType = "text/event-stream; charset=utf-8";
    httpContext.Response.Headers.CacheControl = "no-cache, no-store";
    httpContext.Response.Headers["X-Accel-Buffering"] = "no";

    async ValueTask WriteSseAsync(string eventName, object payload, CancellationToken token)
    {
        var json = JsonSerializer.Serialize(payload, sseJsonOptions);
        await httpContext.Response.WriteAsync($"event: {eventName}\ndata: {json}\n\n", token);
        await httpContext.Response.Body.FlushAsync(token);
    }

    try
    {
        var result = await orchestrator.RunAsync(
            req,
            (evt, token) => WriteSseAsync(evt.Type, evt, token),
            ct);

        await WriteSseAsync("final-result", seals.Seal(req, result), ct);
    }
    // Too late for an error reply once the stream has started. So its last event has the reference, and nothing else.
    // The page shows it, and our web server writes it in its own log (frontend/src/lib/errors/calls.ts).
    catch (Exception error) when (httpContext.Response.HasStarted)
    {
        if (UnexpectedErrors.LogAfterStart(app.Logger, httpContext, error) is { } reference)
        {
            // No token, as in UnexpectedErrors: a person who leaves now must not make a second error.
            await WriteSseAsync("error", new { traceId = reference }, CancellationToken.None);
        }
    }

    return Results.Empty;
}).WithName("StreamAssistant").WithMetadata(new VisitorLimit(VisitorAction.Question), BodyLimits.Question);

app.MapAnswerRatings();

// The only call that saves a car (#559). The caller names the car, and the server works out the result itself. Only our
// short answer comes with the call, as a code, because its rules are in our web server (#584).
app.MapPost("/v1/cases/save-car", async (
    HttpContext httpContext,
    SaveCarRequest req,
    IDvlaVesClient dvla,
    IDvsaMotClient dvsa,
    DvlaVesOptions dvlaOpts,
    DvsaMotOptions dvsaOpts,
    IVehicleCaseMemoryStore caseStore,
    SavedLimits limits,
    TimeProvider clock,
    SignIn signIn,
    CancellationToken ct) =>
{
    // Before the lookup, so a caller who is not signed in makes none.
    var ownerId = await signIn.OwnerIdAsync(httpContext);
    if (ownerId is null)
    {
        return Results.Unauthorized();
    }

    if (req.ShortAnswer is { } answer && !answer.IsKnown())
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            [nameof(req.ShortAnswer)] = ["Send a code from the list, with a count only for \"items\"."]
        });
    }

    var (car, refusal) = await CarLookup.CheckAsync(
        httpContext, new VehicleAuditRequest(req.RegistrationNumber), dvla, dvsa, dvlaOpts, dvsaOpts, ct);
    return car is null
        ? refusal!
        : await CaseSaving.SaveAsync(caseStore, ownerId, car, req.ShortAnswer, limits, clock, app.Logger, ct);
}).WithName("SaveCar")
    .WithMetadata(new VisitorLimit(VisitorAction.Save))
    .Produces<SaveCarResponse>()
    .Produces<SaveRefusal>(StatusCodes.Status409Conflict);

// The only call that saves a conversation (#563). It takes only answers that carry this server's own seal.
app.MapPost("/v1/cases/save-conversation", async (
    HttpContext httpContext,
    SaveConversationRequest req,
    SaveSeals seals,
    IVehicleCaseMemoryStore caseStore,
    SavedLimits limits,
    SignIn signIn,
    CancellationToken ct) =>
{
    var ownerId = await signIn.OwnerIdAsync(httpContext);
    if (ownerId is null)
    {
        return Results.Unauthorized();
    }

    if (req.Answers is not { Count: > 0 and <= SaveConversationRequest.MostAnswers } answers
        || answers.Any(answer => answer is null))
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            [nameof(req.Answers)] = [$"Send 1 to {SaveConversationRequest.MostAnswers} answers."]
        });
    }

    if (req.ConversationId is not { } conversationId || conversationId == Guid.Empty)
    {
        return CaseSaving.ConversationIsRequired();
    }

    // Every seal first, so one wrong answer saves none.
    return answers.All(seals.IsGood)
        ? await CaseSaving.SaveConversationAsync(caseStore, ownerId, conversationId, answers, limits, app.Logger, ct)
        : CaseSaving.AnswersNotOurs();
}).WithName("SaveConversation")
    .WithMetadata(new VisitorLimit(VisitorAction.Save), BodyLimits.Conversation)
    .Produces(StatusCodes.Status204NoContent)
    .Produces<SaveRefusal>(StatusCodes.Status409Conflict);

// What a person saved (#565). A number plate comes only in a body, and never in an address.
app.MapGet("/v1/cases/list", async (
    HttpContext httpContext,
    IVehicleCaseMemoryStore caseStore,
    SignIn signIn,
    CancellationToken ct) =>
    await signIn.OwnerIdAsync(httpContext) is { } ownerId
        ? await SavedRecords.ListAsync(caseStore, ownerId, app.Logger, ct)
        : Results.Unauthorized())
    .WithName("ListSavedCars").WithMetadata(new VisitorLimit(VisitorAction.Save), new NotKept()).Produces<SavedCarsResponse>();

app.MapPost("/v1/cases/open-car", async (
    HttpContext httpContext,
    VehicleAuditRequest req,
    IVehicleCaseMemoryStore caseStore,
    SignIn signIn,
    CancellationToken ct) =>
    await signIn.OwnerIdAsync(httpContext) is { } ownerId
        ? await SavedRecords.OpenCarAsync(caseStore, ownerId, req.RegistrationNumber, app.Logger, ct)
        : Results.Unauthorized())
    .WithName("OpenSavedCar").WithMetadata(new VisitorLimit(VisitorAction.Save), new NotKept()).Produces<OpenCarResponse>();

app.MapGet("/v1/cases/no-car", async (
    HttpContext httpContext,
    IVehicleCaseMemoryStore caseStore,
    SignIn signIn,
    CancellationToken ct) =>
    await signIn.OwnerIdAsync(httpContext) is { } ownerId
        ? await SavedRecords.OpenNoCarAsync(caseStore, ownerId, app.Logger, ct)
        : Results.Unauthorized())
    .WithName("OpenSavedAnswersWithNoCar").WithMetadata(new VisitorLimit(VisitorAction.Save), new NotKept()).Produces<SavedAnswersResponse>();

app.MapPost("/v1/cases/delete-car", async (
    HttpContext httpContext,
    VehicleAuditRequest req,
    IVehicleCaseMemoryStore caseStore,
    SignIn signIn,
    CancellationToken ct) =>
    await signIn.OwnerIdAsync(httpContext) is { } ownerId
        ? await SavedRecords.DeleteCarAsync(caseStore, ownerId, req.RegistrationNumber, app.Logger, ct)
        : Results.Unauthorized())
    .WithName("DeleteSavedCar").WithMetadata(new VisitorLimit(VisitorAction.Save)).Produces(StatusCodes.Status204NoContent);

app.MapPost("/v1/cases/delete-no-car", async (
    HttpContext httpContext,
    NoFields _,
    IVehicleCaseMemoryStore caseStore,
    SignIn signIn,
    CancellationToken ct) =>
    await signIn.OwnerIdAsync(httpContext) is { } ownerId
        ? await SavedRecords.DeleteNoCarAsync(caseStore, ownerId, app.Logger, ct)
        : Results.Unauthorized())
    .WithName("DeleteSavedAnswersWithNoCar").WithMetadata(new VisitorLimit(VisitorAction.Save)).Produces(StatusCodes.Status204NoContent);

app.MapPost("/v1/cases/delete-conversation", async (
    HttpContext httpContext,
    DeleteConversationRequest req,
    IVehicleCaseMemoryStore caseStore,
    SignIn signIn,
    CancellationToken ct) =>
    await signIn.OwnerIdAsync(httpContext) is { } ownerId
        ? await SavedRecords.DeleteConversationAsync(caseStore, ownerId, req.ConversationId, app.Logger, ct)
        : Results.Unauthorized())
    .WithName("DeleteSavedConversation").WithMetadata(new VisitorLimit(VisitorAction.Save)).Produces(StatusCodes.Status204NoContent);

app.MapPost("/v1/cases/delete-all", async (
    HttpContext httpContext,
    NoFields _,
    IVehicleCaseMemoryStore caseStore,
    SignIn signIn,
    CancellationToken ct) =>
    await signIn.OwnerIdAsync(httpContext) is { } ownerId
        ? await SavedRecords.DeleteAllAsync(caseStore, ownerId, app.Logger, ct)
        : Results.Unauthorized())
    .WithName("DeleteAllSaved").WithMetadata(new VisitorLimit(VisitorAction.Save)).Produces(StatusCodes.Status204NoContent);

if (mcpEndpointOn)
{
    var mcp = app.MapMcp("/mcp");
    if (mcpNeedsSignIn)
    {
        mcp.RequireAuthorization();
    }
}

app.Run();

// Shared by every endpoint that takes rights details, so they all reject the same impossible values.
static IResult? ValidateCraInput(DateOnly purchaseDate, DateOnly faultReportedDate, DateOnly today, decimal? cashPriceGbp)
{
    if (cashPriceGbp <= 0m)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            [nameof(CraCheckRequest.CashPriceGbp)] = [JevVerifiers.CashPriceMessage]
        });
    }

    var error = faultReportedDate < purchaseDate
        ? "Fault reported date cannot precede the purchase date."
        : faultReportedDate > today
        ? "Fault reported date cannot be in the future."
        : null;

    return error is null
        ? null
        : Results.ValidationProblem(new Dictionary<string, string[]>
        {
            [nameof(CraCheckRequest.FaultReportedDate)] = [error]
        });
}

// The chat box has the same limit (maxLength in AskBox.tsx). Here it also stops a caller that does not use our page.
static IResult? ValidateMessage(string? message)
{
    const int mostCharacters = 1_000;
    var problem = string.IsNullOrWhiteSpace(message)
        ? "A message is required to run the Kerbscope assistant."
        : message.Length > mostCharacters
            ? "That question is too long. Use 1,000 characters or fewer."
            : null;
    return problem is null
        ? null
        : Results.ValidationProblem(new Dictionary<string, string[]> { [nameof(AgentRunRequest.Message)] = [problem] });
}

// The page keeps to this limit (lib/chat/earlier.ts). Here it also stops a caller that does not use our page. The
// harness refuses too many of them.
static IResult? ValidateHistory(IReadOnlyList<EarlierQuestion>? history)
{
    var isWrong = history?.Any(earlier => string.IsNullOrWhiteSpace(earlier?.Question)
        || earlier.Question.Length > EarlierQuestions.MostCharacters) == true;
    return isWrong
        ? Results.ValidationProblem(new Dictionary<string, string[]>
        {
            [nameof(AgentRunRequest.History)] = [$"Each earlier question needs 1 to {EarlierQuestions.MostCharacters:N0} characters."]
        })
        : null;
}

// Every other environment is treated as the live website.
static bool IsOurTesting(IHostEnvironment env) => env.IsDevelopment() || env.IsEnvironment("Testing");

public partial class Program;
