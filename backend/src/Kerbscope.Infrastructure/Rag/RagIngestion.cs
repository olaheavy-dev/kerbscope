using Npgsql;
using System.Data.Common;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Kerbscope.Core.Rag;
using Kerbscope.Core.Recalls;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.AI;
using Pgvector;

namespace Kerbscope.Infrastructure.Rag;

/// <summary>
/// Fills the tables of the new search from our own passages and DVSA's recalls (#670). A run that is repeated changes nothing,
/// and one that fails leaves what people see as it was: the next one carries on from what was saved.
/// </summary>
public sealed class RagIngestion(
    string connectionString,
    IEmbeddingGenerator<string, Embedding<float>>? embeddings,
    string model,
    TimeProvider clock,
    Action<string> say,
    int leastRecalls = RagIngestion.LeastRecalls)
{
    public const string RecallsSource = "dvsa-recalls";

    /// <summary>The same file for the recall card, on its own, because the card needs no vectors (#698).</summary>
    public const string RecallCardSource = "dvsa-recalls-card";

    /// <summary>The file of 1 January 2027 has 9,095, and it grows.</summary>
    public const int LeastRecalls = 8_000;

    /// <summary>Inside OpenAI's limits for one request: 2,048 texts and 300,000 tokens. All texts together have 3 million bytes.</summary>
    private const int BatchSize = 500;

    private const string OpenLicence = "OGL-3.0";

    /// <summary>Text under another licence may not be stored or sent (decision 0004).</summary>
    private static readonly string[] AllowedLicences = [OpenLicence, "kerbscope-curated"];

    private readonly PooledDbContextFactory<KerbscopeDbContext> _databases = KerbscopeDb.Factory(connectionString);

    /// <param name="passages">The text of each of our files, by its name. Null leaves our passages as they are.</param>
    /// <param name="recalls">Gets DVSA's file. Null leaves the recalls as they are.</param>
    /// <param name="questions">When one of them loses its passage, none of our passages changes (#671).</param>
    /// <param name="card">Gets the file for the recall card. Null leaves the card as it is.</param>
    /// <returns>True when every source is as it should be.</returns>
    public async Task<bool> RunAsync(
        IReadOnlyDictionary<string, string>? passages, Func<CancellationToken, Task<byte[]>>? recalls,
        IReadOnlyList<FixedQuestion>? questions = null, RecallCardFile? card = null, CancellationToken ct = default)
    {
        // A lock for a transaction also works behind a connection pooler, and it ends by itself if the program dies.
        await using var holder = await _databases.CreateDbContextAsync(ct);
        await using var hold = await holder.Database.BeginTransactionAsync(ct);
        if (!await holder.Database.SqlQuery<bool>(
                $"""SELECT pg_try_advisory_xact_lock(hashtextextended('kerbscope ingest ' || current_schema(), 0)) AS "Value" """).SingleAsync(ct))
        {
            say("Another run is working, so this one did nothing.");
            return false;
        }

        // The database ends a transaction that is quiet for too long, and another run could then start. EF Core connects again
        // by itself, without the lock, so this asks for the lock and not only for an answer.
        async Task StillAloneAsync()
        {
            var isAlone = false;
            try
            {
                // ReSharper disable once AccessToDisposedClosure : it is only called before this method ends.
                isAlone = await holder.Database.SqlQuery<bool>(
                    $"""SELECT EXISTS (SELECT FROM pg_locks WHERE locktype = 'advisory' AND pid = pg_backend_pid() AND granted) AS "Value" """).SingleAsync(ct);
            }
            catch (DbException)
            {
                // The connection is gone, and the lock with it.
            }

            if (!isAlone) throw new IngestionException("This run lost its lock, so it stopped.");
        }

        var isDone = true;
        // First, so that nothing at OpenAI can keep the card waiting. It also stores the bytes before the search changes some.
        var isCardDone = card is null || await WatchedAsync(RecallFile(RecallCardSource), run => CardAsync(run, card, StillAloneAsync, ct), ct);
        isDone &= isCardDone;
        if (passages is not null) isDone &= await PassagesAsync(passages, questions ?? [], StillAloneAsync, ct);
        // A copy that a person brought can have the wrong day or be the wrong file, and the search pays for each new text in it.
        if (recalls is not null && !isCardDone && card?.DownloadedOn is not null)
        {
            say("The recalls of the search stay as they are, because the recall card refused this file.");
        }
        else if (recalls is not null)
        {
            isDone &= await WatchedAsync(
                RecallFile(RecallsSource),
                async run => await RecallsAsync(run, await recalls(ct), StillAloneAsync, ct),
                ct);
        }

        return isDone;
    }

    private async Task<bool> PassagesAsync(
        IReadOnlyDictionary<string, string> files, IReadOnlyList<FixedQuestion> questions, Func<Task> stillAloneAsync, CancellationToken ct)
    {
        // An image without our files must not empty the search.
        if (files.Count == 0)
        {
            say("There are no files of ours, so nothing changed.");
            return false;
        }

        // All are read before the first is published, so that two files with one source cannot take each other's place.
        var read = new List<(string Name, string Markdown, IReadOnlyList<RagDocumentChunk> Chunks)>();
        foreach (var (name, markdown) in files.OrderBy(file => file.Key, StringComparer.Ordinal))
        {
            try
            {
                var chunks = MarkdownRagChunker.ParseDocument(markdown);
                if (chunks.Count == 0) throw new FormatException("It has no passage.");
                if (!AllowedLicences.Contains(chunks[0].Licence)) throw new FormatException($"Its licence '{chunks[0].Licence}' is not allowed.");
                read.Add((name, markdown, chunks));
            }
            // It has no source that we can trust, so there is no row to write this to.
            catch (Exception error) when (error is FormatException or ArgumentException)
            {
                say($"{name}: refused. {error.Message}");
            }
        }

        var bySource = read.ToLookup(file => file.Chunks[0].SourceId, StringComparer.Ordinal);
        foreach (var same in bySource.Where(same => same.Count() > 1))
        {
            say($"{string.Join(", ", same.Select(file => file.Name))}: refused. They have the same source '{same.Key}'.");
        }

        var isReadable = read.Count == files.Count && bySource.Count == files.Count;
        var isDone = isReadable;
        var readable = bySource.Where(same => same.Count() == 1).Select(same => same.Single()).ToList();
        var problem = await ProblemAsync([.. readable.SelectMany(file => file.Chunks)], questions, stillAloneAsync, ct);
        // A run that lost its lock stops here, also when the problem hides that.
        await stillAloneAsync();
        foreach (var (_, markdown, chunks) in readable)
        {
            var first = chunks[0];
            isDone &= await WatchedAsync(
                new RagSourceRow
                {
                    SourceId = first.SourceId,
                    Collection = first.Collection,
                    Kind = RagSourceKind.OwnFile,
                    Address = first.CanonicalUrl,
                    Licence = first.Licence,
                    State = RagSourceState.Watched,
                    CheckEveryDays = 1
                },
                run => problem is null ? PublishAsync(run, markdown, chunks, stillAloneAsync, ct) : throw new IngestionException(problem),
                ct);
        }

        // A file that could not be read is not a file that is gone. And when nothing new shows, nothing old goes.
        if (isReadable && problem is null)
        {
            await stillAloneAsync();
            string[] known = [.. bySource.Select(same => same.Key)];
            await using var db = await _databases.CreateDbContextAsync(ct);
            var gone = await db.RagSources
                .Where(row => row.Kind == RagSourceKind.OwnFile && row.State == RagSourceState.Watched && !known.Contains(row.SourceId))
                .ExecuteUpdateAsync(set => set
                    .SetProperty(row => row.State, RagSourceState.Stopped)
                    .SetProperty(row => row.LiveGeneration, (int?)null), ct);
            if (gone > 0) say($"{gone} sources are no longer in our files, so search does not find them.");
        }

        return isDone;
    }

    /// <summary>
    /// Asks the fixed questions of all passages of this release together, before one of them shows, because the search uses
    /// only a whole release. Gives what is wrong, or null.
    /// </summary>
    private async Task<string?> ProblemAsync(
        IReadOnlyList<RagDocumentChunk> passages, IReadOnlyList<FixedQuestion> questions, Func<Task> stillAloneAsync, CancellationToken ct)
    {
        // A passage of a file that was refused is not here, and the run fails for that already.
        var asked = questions.Where(question => passages.Any(passage => passage.SectionRef == question.Section)).ToList();
        if (asked.Count == 0) return null;
        try
        {
            var vectors = await VectorsAsync([.. passages.Select(EmbeddingText.Of), .. asked.Select(question => question.Question)], stillAloneAsync, ct);
            var ofPassage = passages.Zip(vectors).ToDictionary(item => item.First, item => item.Second);
            var lost = asked.Zip(vectors.Skip(passages.Count))
                .Where(item => MeaningSearch.Best(item.First.Question, passages, passage => Likeness(ofPassage[passage], item.Second), FixedQuestion.Shown)
                    .All(hit => hit.Chunk.SectionRef != item.First.Section))
                .Select(item => $"\"{item.First.Question}\" no longer finds {item.First.Section}.")
                .ToList();
            return lost.Count == 0 ? null : string.Join(" ", lost);
        }
        catch (Exception error) when (!ct.IsCancellationRequested)
        {
            return Reason(error);
        }
    }

    /// <summary>What the database calls 1 less the cosine distance.</summary>
    private static double Likeness(Vector one, Vector other)
    {
        ReadOnlySpan<float> a = one.Memory.Span, b = other.Memory.Span;
        double product = 0, squareA = 0, squareB = 0;
        for (var i = 0; i < a.Length; i++)
        {
            product += (double)a[i] * b[i];
            squareA += (double)a[i] * a[i];
            squareB += (double)b[i] * b[i];
        }

        return product / Math.Sqrt(squareA * squareB);
    }

    /// <summary>Does the work for one source and writes down how it went. Only a stopped program or a lost database gets out.</summary>
    private async Task<bool> WatchedAsync(RagSourceRow source, Func<RagIngestionRunRow, Task> workAsync, CancellationToken ct)
    {
        var run = new RagIngestionRunRow
        {
            RunId = Guid.CreateVersion7(),
            SourceId = source.SourceId,
            StartedAt = clock.GetUtcNow(),
            Result = RagRunResult.Running
        };
        await using (var db = await _databases.CreateDbContextAsync(ct))
        {
            if (!await db.RagSources.AnyAsync(row => row.SourceId == source.SourceId, ct)) db.Add(source);
            db.Add(run);
            await db.SaveChangesAsync(ct);
        }

        try
        {
            await workAsync(run);
            run.Result = run.Added + run.Changed + run.Removed > 0 ? RagRunResult.Published : RagRunResult.Unchanged;
        }
        catch (Exception error) when (!ct.IsCancellationRequested)
        {
            run.Result = RagRunResult.Failed;
            run.Problem = Reason(error);
        }

        run.FinishedAt = clock.GetUtcNow();
        await using (var db = await _databases.CreateDbContextAsync(ct))
        {
            db.Update(run);
            await db.SaveChangesAsync(ct);
            if (run.Result != RagRunResult.Failed)
            {
                var isNew = run.Result == RagRunResult.Published;
                await db.RagSources.Where(row => row.SourceId == source.SourceId).ExecuteUpdateAsync(set => set
                    .SetProperty(row => row.Collection, source.Collection)
                    .SetProperty(row => row.Address, source.Address)
                    .SetProperty(row => row.Licence, source.Licence)
                    .SetProperty(row => row.LastCheckedAt, run.FinishedAt)
                    .SetProperty(row => row.LastChangedAt, row => isNew ? run.FinishedAt : row.LastChangedAt), ct);
            }
        }

        say($"{source.SourceId}: {run.Result}, {run.Added} added, {run.Changed} changed, {run.Removed} removed. {run.Problem}".TrimEnd());
        return run.Result != RagRunResult.Failed;
    }

    /// <summary>The words of an error that is not ours can hold a part of a key or a password, so only its kind is kept.</summary>
    private static string Reason(Exception error) => error switch
    {
        IngestionException or InvalidDataException => error.Message,
        HttpRequestException { StatusCode: { } status } => $"The download was refused ({(int)status}).",
        // The code says what is wrong, such as 42501 for a missing right, and holds no secret.
        PostgresException { SqlState: var state } => $"The database refused it ({state}).",
        { InnerException: PostgresException inner } => Reason(inner),
        _ => error.GetType().Name
    };

    private async Task PublishAsync(RagIngestionRunRow run, string markdown, IReadOnlyList<RagDocumentChunk> chunks, Func<Task> stillAloneAsync, CancellationToken ct)
    {
        await stillAloneAsync();
        await using var db = await _databases.CreateDbContextAsync(ct);
        var source = await db.RagSources.AsNoTracking().SingleAsync(row => row.SourceId == run.SourceId, ct);
        var fileHash = Hash(markdown);
        var before = await db.RagChunks.AsNoTracking()
            .Where(row => row.SourceId == run.SourceId && row.Generation == source.LiveGeneration)
            .Join(db.RagDocumentVersions, row => row.VersionId, version => version.VersionId, (row, version) => new
            {
                row.SectionRef, row.ContentHash, row.EmbeddingModel, FileHash = version.ContentHash
            })
            .ToDictionaryAsync(row => row.SectionRef, StringComparer.Ordinal, ct);
        // Also made again when our code reads the same file in another way.
        var hashes = chunks.ToDictionary(chunk => chunk.SectionRef, HashOf, StringComparer.Ordinal);
        if (source.State == RagSourceState.Watched && before.Count == hashes.Count
            && before.Values.All(row => row.FileHash == fileHash && row.EmbeddingModel == model
                && hashes.GetValueOrDefault(row.SectionRef) == row.ContentHash))
        {
            return;
        }

        var vectors = await VectorsAsync([.. chunks.Select(EmbeddingText.Of)], stillAloneAsync, ct);

        // Everything below shows at once, or not at all.
        await using var all = await db.Database.BeginTransactionAsync(ct);
        var now = clock.GetUtcNow();
        var version = await db.RagDocumentVersions
            .Where(row => row.SourceId == run.SourceId && row.ContentHash == fileHash)
            .Select(row => (Guid?)row.VersionId).FirstOrDefaultAsync(ct);
        if (version is null)
        {
            version = Guid.CreateVersion7();
            db.Add(new RagDocumentVersionRow
            {
                VersionId = version.Value, SourceId = run.SourceId, Content = markdown, ContentHash = fileHash, FetchedAt = now
            });
        }

        // After a file was gone and came back, its old rows are still there, so the live number is not enough.
        var generation = 1 + (await db.RagChunks.Where(row => row.SourceId == run.SourceId).MaxAsync(row => (int?)row.Generation, ct) ?? 0);
        db.AddRange(chunks.Select((chunk, place) => new RagChunkRow
        {
            ChunkId = Guid.CreateVersion7(),
            SourceId = run.SourceId,
            Generation = generation,
            VersionId = version.Value,
            Collection = chunk.Collection,
            SectionRef = chunk.SectionRef,
            Title = chunk.Title,
            Content = chunk.Content,
            SearchText = chunk.SearchText,
            CanonicalUrl = chunk.CanonicalUrl,
            EffectiveDate = chunk.EffectiveDate,
            ContentHash = hashes[chunk.SectionRef],
            ReviewState = "approved",
            EmbeddingModel = model,
            Embedding = vectors[place],
            IngestedAt = now
        }));
        await db.SaveChangesAsync(ct);
        await db.RagSources.Where(row => row.SourceId == run.SourceId).ExecuteUpdateAsync(set => set
            .SetProperty(row => row.LiveGeneration, generation)
            .SetProperty(row => row.State, RagSourceState.Watched), ct);
        // The one before stays, to go back to.
        await db.RagChunks.Where(row => row.SourceId == run.SourceId && row.Generation != generation && row.Generation != source.LiveGeneration)
            .ExecuteDeleteAsync(ct);
        await all.CommitAsync(ct);

        run.Added = hashes.Keys.Count(section => !before.ContainsKey(section));
        run.Removed = before.Keys.Count(section => !hashes.ContainsKey(section));
        // A new date or licence in the file changes every passage.
        run.Changed = hashes.Count - run.Added;
    }

    /// <summary>From the vectors that we paid for, and from OpenAI for the others. Those are kept before anything else happens.</summary>
    private async Task<Vector[]> VectorsAsync(IReadOnlyList<string> texts, Func<Task> stillAloneAsync, CancellationToken ct)
    {
        await using var db = await _databases.CreateDbContextAsync(ct);
        var hashes = texts.Select(Hash).ToArray();
        var kept = await db.RagEmbeddings.AsNoTracking()
            .Where(row => row.EmbeddingModel == model && hashes.Contains(row.TextHash))
            .ToDictionaryAsync(row => row.TextHash, row => row.Embedding, StringComparer.Ordinal, ct);
        var missing = texts.Zip(hashes).Where(item => !kept.ContainsKey(item.Second)).DistinctBy(item => item.Second).ToArray();
        foreach (var batch in missing.Chunk(BatchSize))
        {
            var made = await GenerateAsync([.. batch.Select(item => item.First)], stillAloneAsync, ct);
            foreach (var ((_, hash), vector) in batch.Zip(made))
            {
                kept[hash] = new Vector(vector);
                db.Add(new RagEmbeddingRow { TextHash = hash, EmbeddingModel = model, Embedding = kept[hash], CreatedAt = clock.GetUtcNow() });
            }

            await db.SaveChangesAsync(ct);
        }

        return [.. hashes.Select(hash => kept[hash])];
    }

    private async Task<ReadOnlyMemory<float>[]> GenerateAsync(IReadOnlyList<string> texts, Func<Task> stillAloneAsync, CancellationToken ct)
    {
        await stillAloneAsync();
        if (embeddings is null) throw new IngestionException("This run has no connection to OpenAI.");
        var made = await embeddings.GenerateAsync(texts, cancellationToken: ct);
        // The call can take minutes, and what comes next is written.
        await stillAloneAsync();
        return made.Count == texts.Count && made.All(vector => vector.Vector.Length == RagTables.Numbers && vector.Vector.Span.ContainsAnyExcept(0f))
            ? [.. made.Select(vector => vector.Vector)]
            : throw new IngestionException("The embeddings that came back do not fit the texts.");
    }

    private static RagSourceRow RecallFile(string sourceId) => new()
    {
        SourceId = sourceId,
        Collection = RagCollection.Recalls,
        Kind = RagSourceKind.RecallsFile,
        Address = DvsaRecallFile.Address.ToString(),
        Licence = OpenLicence,
        State = RagSourceState.Watched,
        CheckEveryDays = 1
    };

    private async Task CardAsync(RagIngestionRunRow run, RecallCardFile card, Func<Task> stillAloneAsync, CancellationToken ct)
    {
        var content = await card.ReadAsync(ct);
        var today = JevVerifiers.GetUkToday(clock);
        var day = card.DownloadedOn ?? today;
        if (day > today) throw new IngestionException("The day of the download is still to come.");

        await using var db = await _databases.CreateDbContextAsync(ct);
        var rows = db.RecallFiles.Where(row => row.SourceId == RecallCardSource);
        var before = await rows.Select(row => new { row.ContentHash, row.LineCount, row.DownloadedOn }).SingleOrDefaultAsync(ct);
        if (day < before?.DownloadedOn) throw new IngestionException("The recall file was downloaded before the one in the table.");

        var hash = Convert.ToHexStringLower(SHA256.HashData(content));
        if (hash == before?.ContentHash)
        {
            await stillAloneAsync();
            await rows.ExecuteUpdateAsync(set => set.SetProperty(row => row.DownloadedOn, day), ct);
            return;
        }

        using var text = new StreamReader(new MemoryStream(content));
        var count = RecallCatalogue.Read(text, day).Count;
        // The file only grows, so a much shorter one was cut off on its way here.
        if (count < card.LeastLines || count < before?.LineCount * 0.9)
        {
            throw new IngestionException($"The recall file has only {count} lines for the card, and the last one had {before?.LineCount ?? 0}.");
        }

        await stillAloneAsync();
        var isReplaced = await rows.ExecuteUpdateAsync(set => set
            .SetProperty(row => row.Content, content)
            .SetProperty(row => row.ContentHash, hash)
            .SetProperty(row => row.LineCount, count)
            .SetProperty(row => row.DownloadedOn, day), ct) > 0;
        if (isReplaced)
        {
            run.Changed = 1;
            return;
        }

        db.Add(new RecallFileRow { SourceId = RecallCardSource, Content = content, ContentHash = hash, LineCount = count, DownloadedOn = day });
        await db.SaveChangesAsync(ct);
        run.Added = 1;
    }

    private async Task RecallsAsync(RagIngestionRunRow run, byte[] file, Func<Task> stillAloneAsync, CancellationToken ct)
    {
        // PostgreSQL refuses this character, and each run would then pay for the same batch.
        file.AsSpan().Replace((byte)0, (byte)' ');
        using var text = new StreamReader(new MemoryStream(file));
        var recalls = RecallText.ReadAll(text);
        await using var db = await _databases.CreateDbContextAsync(ct);
        var before = await db.RagRecallChunks.AsNoTracking()
            .Where(row => row.EmbeddingModel == model)
            .Select(row => new { row.RecallNumber, row.ContentHash, row.LaunchedOn })
            .ToDictionaryAsync(row => row.RecallNumber, StringComparer.Ordinal, ct);

        // The file only grows, so a much shorter one was cut off on its way here.
        if (recalls.Count < leastRecalls || recalls.Count < before.Count * 0.9)
        {
            throw new IngestionException($"The recall file has only {recalls.Count} recalls, and the table has {before.Count}.");
        }

        // A file that was saved by hand some time ago would take the newest recalls away. A day that is still to come is a
        // mistake in the file, and would have us refuse every file until then.
        var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        if (Newest(recalls.Select(recall => recall.LaunchedOn)) < Newest(before.Values.Select(row => row.LaunchedOn)))
        {
            throw new IngestionException("The recall file is older than the recalls in the table.");
        }

        var different = recalls.Where(recall => before.GetValueOrDefault(recall.Number)?.ContentHash != HashOf(recall)).ToArray();
        foreach (var batch in different.Chunk(BatchSize))
        {
            var vectors = await GenerateAsync([.. batch.Select(EmbeddingText.Of)], stillAloneAsync, ct);
            await using var all = await db.Database.BeginTransactionAsync(ct);
            await TakeOutAsync(db, [.. batch.Select(recall => recall.Number).Where(before.ContainsKey)], ct);
            db.AddRange(batch.Zip(vectors, (recall, vector) => new RagRecallChunkRow
            {
                RecallNumber = recall.Number,
                SourceId = RecallsSource,
                Kind = recall.Kind,
                Make = recall.Make,
                Models = [.. recall.Models],
                LaunchedOn = recall.LaunchedOn,
                Content = recall.Words,
                ContentHash = HashOf(recall),
                EmbeddingModel = model,
                Embedding = Half(vector.Span),
                IngestedAt = clock.GetUtcNow()
            }));
            await db.SaveChangesAsync(ct);
            await all.CommitAsync(ct);
            db.ChangeTracker.Clear();
            var changed = batch.Count(recall => before.ContainsKey(recall.Number));
            run.Changed += changed;
            run.Added += batch.Length - changed;
        }

        // Last, so that a run that fails takes nothing away.
        string[] gone = [.. before.Keys.Except(recalls.Select(recall => recall.Number), StringComparer.Ordinal)];
        if (gone.Length > 0)
        {
            await stillAloneAsync();
            await using var all = await db.Database.BeginTransactionAsync(ct);
            await TakeOutAsync(db, gone, ct);
            await all.CommitAsync(ct);
            run.Removed = gone.Length;
        }

        DateOnly Newest(IEnumerable<DateOnly> days) => days.Where(day => day <= today).DefaultIfEmpty().Max();
    }

    /// <summary>Keeps the old words with the day, so that we can show what a recall said (the owner's choice, #670).</summary>
    private async Task TakeOutAsync(KerbscopeDbContext db, string[] numbers, CancellationToken ct)
    {
        if (numbers.Length == 0) return;
        var rows = db.RagRecallChunks.Where(row => row.EmbeddingModel == model && numbers.Contains(row.RecallNumber));
        var old = await rows.Select(row => new { row.RecallNumber, row.Kind, row.Make, row.Models, row.LaunchedOn, row.Content, row.IngestedAt })
            .ToListAsync(ct);
        db.AddRange(old.Select(row =>
        {
            var content = JsonSerializer.Serialize(new
            {
                row.RecallNumber, Kind = row.Kind.ToString(), row.Make, row.Models, row.LaunchedOn, row.Content, From = row.IngestedAt, Until = clock.GetUtcNow()
            });
            return new RagDocumentVersionRow
            {
                VersionId = Guid.CreateVersion7(), SourceId = RecallsSource, Content = content, ContentHash = Hash(content), FetchedAt = row.IngestedAt
            };
        }));
        await db.SaveChangesAsync(ct);
        await rows.ExecuteDeleteAsync(ct);
    }

    private static HalfVector Half(ReadOnlySpan<float> numbers)
    {
        var halves = new Half[numbers.Length];
        for (var i = 0; i < halves.Length; i++) halves[i] = (Half)numbers[i];
        return new HalfVector(halves);
    }

    /// <summary>The search compares it with the passages of its own release (#671).</summary>
    internal static string HashOf(RagDocumentChunk chunk) => Hash(JsonSerializer.Serialize(
        new { chunk.Collection, chunk.SectionRef, chunk.Title, chunk.Content, chunk.SearchText, chunk.CanonicalUrl, chunk.EffectiveDate }));

    private static string HashOf(RecallText recall) => Hash(JsonSerializer.Serialize(
        new { Kind = recall.Kind.ToString(), recall.Make, recall.Models, recall.LaunchedOn, recall.Words }));

    private static string Hash(string text) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)));
}
