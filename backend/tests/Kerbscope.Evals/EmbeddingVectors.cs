using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Kerbscope.Evals;

/// <summary>
/// The vectors of a run, kept in a file so that a score costs nothing to repeat. Each number is stored in one byte. A vector is
/// found by the SHA-256 of its text, so a text that changed has none.
/// </summary>
public sealed class EmbeddingVectors(string model, IReadOnlyDictionary<string, string> vectors)
{
    private readonly Dictionary<string, sbyte[]> _read = new(StringComparer.Ordinal);

    public string Model { get; } = model;

    public IReadOnlyDictionary<string, string> Vectors { get; } = vectors;

    public static EmbeddingVectors From(string model, IEnumerable<(string Text, float[] Vector)> items) =>
        new(model, items.DistinctBy(item => item.Text).ToDictionary(item => Key(item.Text), item => Pack(item.Vector), StringComparer.Ordinal));

    public static EmbeddingVectors Load(string path) =>
        JsonSerializer.Deserialize<EmbeddingVectors>(File.ReadAllText(path), JsonSerializerOptions.Web)
            ?? throw new InvalidOperationException($"{path} is empty.");

    public void Save(string path) => File.WriteAllText(path, JsonSerializer.Serialize(this, JsonSerializerOptions.Web) + "\n");

    /// <summary>The cosine of the angle between two texts: 1 is the same direction.</summary>
    public double Likeness(string one, string other)
    {
        sbyte[] a = Read(one), b = Read(other);
        long product = 0, squareA = 0, squareB = 0;
        for (var i = 0; i < a.Length; i++)
        {
            product += a[i] * b[i];
            squareA += a[i] * a[i];
            squareB += b[i] * b[i];
        }

        return product / Math.Sqrt((double)squareA * squareB);
    }

    private sbyte[] Read(string text)
    {
        var key = Key(text);
        if (!_read.TryGetValue(key, out var vector))
        {
            vector = Array.ConvertAll(
                Convert.FromBase64String(Vectors.TryGetValue(key, out var packed)
                    ? packed
                    : throw new KeyNotFoundException($"No saved vector for a text of {text.Length} characters. It changed after the run.")),
                number => unchecked((sbyte)number));
            _read[key] = vector;
        }

        return vector;
    }

    private static string Pack(float[] vector)
    {
        var largest = vector.Max(Math.Abs);
        return Convert.ToBase64String(Array.ConvertAll(vector, number => unchecked((byte)(sbyte)Math.Round(number / largest * 127))));
    }

    private static string Key(string text) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)))[..16];
}
