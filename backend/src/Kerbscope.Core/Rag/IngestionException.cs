namespace Kerbscope.Core.Rag;

/// <summary>A problem in our own words. They hold no part of a key, so they can be shown and kept.</summary>
public class IngestionException(string message, Exception? inner = null) : Exception(message, inner);
