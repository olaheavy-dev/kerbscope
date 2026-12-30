using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Text;
using Microsoft.Extensions.AI;

namespace Kerbscope.Evals;

/// <summary>
/// Notes what one AI call did. The app hides every error, because a person must never see one, and it adds safety
/// warnings to the AI's choice. A paid run needs the error and the AI's own choice, so this notes them first.
/// One for each call, and never disposed: the client inside is shared.
/// </summary>
public sealed class RecordingChatClient(IChatClient inner) : DelegatingChatClient(inner)
{
    private readonly StringBuilder _reply = new();

    public Exception? Error { get; private set; }

    public bool Asked { get; private set; }

    public IReadOnlyList<ChatMessage> Sent { get; private set; } = [];

    public string Reply => _reply.ToString();

    public UsageDetails? Usage { get; private set; }

    public TimeSpan Elapsed { get; private set; }

    /// <summary>An agent asks for a whole reply, which must be noted too (#487).</summary>
    public override Task<ChatResponse> GetResponseAsync(
        IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
        GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

    public override async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<ChatMessage> messages,
        ChatOptions? options = null,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        Asked = true;
        Sent = [.. messages];
        var time = Stopwatch.StartNew();
        await using var updates = base.GetStreamingResponseAsync(Sent, options, cancellationToken)
            .GetAsyncEnumerator(cancellationToken);
        while (true)
        {
            try
            {
                if (!await updates.MoveNextAsync())
                {
                    break;
                }
            }
            catch (Exception error)
            {
                Error = error;
                Elapsed = time.Elapsed;
                throw;
            }

            _reply.Append(updates.Current.Text);
            Usage = updates.Current.Contents.OfType<UsageContent>().LastOrDefault()?.Details ?? Usage;
            yield return updates.Current;
        }

        Elapsed = time.Elapsed;
    }
}
