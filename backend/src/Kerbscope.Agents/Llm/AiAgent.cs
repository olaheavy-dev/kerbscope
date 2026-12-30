using Microsoft.Agents.AI;
using Microsoft.Extensions.AI;

namespace Kerbscope.Agents.Llm;

/// <summary>One question to the AI, as an agent of Microsoft Agent Framework.</summary>
internal static class AiAgent
{
    /// <summary>
    /// The client is used as it is, so the framework adds no tools and no second call. We pass no
    /// session, so each run gets a new one that is thrown away, with its history. It gets no logger and no tracing: <see cref="MeteredChatClient"/> writes down each call without its words.
    /// </summary>
    public static ChatClientAgent Create(IChatClient client, string id, ChatOptions options) => new(client, new ChatClientAgentOptions
    {
        Id = id,
        Name = id,
        ChatOptions = options,
        UseProvidedChatClientAsIs = true
    });
}
