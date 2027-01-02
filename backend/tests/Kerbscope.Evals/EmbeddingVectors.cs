using System.Security.Cryptography;
using System.Text;

namespace Kerbscope.Evals;

/// <summary>
/// The vectors of a run, kept in a file so that a score costs nothing to repeat. A vector is found by the SHA-256 of its text,
/// so a text that changed has none. The file is binary, because long random text can look like a number plate to our check:
/// how many numbers a vector has, and then, for each text, 8 bytes of its hash and one byte for each number.
/// </summary>
public sealed class EmbeddingVectors(IReadOnlyDictionary<string, sbyte[]> vectors)
{
    private const int KeyBytes = 8;

    private readonly Dictionary<(string, string), double> _likeness = [];

    public static EmbeddingVectors From(IEnumerable<(string Text, float[] Vector)> items) =>
        new(items.DistinctBy(item => item.Text).ToDictionary(item => Key(item.Text), item => Pack(item.Vector), StringComparer.Ordinal));

    public static EmbeddingVectors Load(string path)
    {
        using var file = new BinaryReader(File.OpenRead(path));
        var numbers = file.ReadInt32();
        var vectors = new Dictionary<string, sbyte[]>(StringComparer.Ordinal);
        while (file.BaseStream.Position < file.BaseStream.Length)
        {
            var key = Convert.ToHexStringLower(file.ReadBytes(KeyBytes));
            vectors.Add(key, Array.ConvertAll(file.ReadBytes(numbers), number => unchecked((sbyte)number)));
        }

        return new(vectors);
    }

    public void Save(string path)
    {
        using var file = new BinaryWriter(File.Create(path));
        file.Write(vectors.First().Value.Length);
        foreach (var (key, vector) in vectors.OrderBy(item => item.Key, StringComparer.Ordinal))
        {
            file.Write(Convert.FromHexString(key));
            file.Write(Array.ConvertAll(vector, number => unchecked((byte)number)));
        }
    }

    /// <summary>The cosine of the angle between two texts: 1 is the same direction.</summary>
    public double Likeness(string one, string other)
    {
        // Every variant asks for the same pairs.
        if (_likeness.TryGetValue((one, other), out var known))
        {
            return known;
        }

        sbyte[] a = Find(one), b = Find(other);
        long product = 0, squareA = 0, squareB = 0;
        for (var i = 0; i < a.Length; i++)
        {
            product += a[i] * b[i];
            squareA += a[i] * a[i];
            squareB += b[i] * b[i];
        }

        return _likeness[(one, other)] = product / Math.Sqrt((double)squareA * squareB);
    }

    /// <summary>The saved vector of a text, for a stand-in of OpenAI.</summary>
    public float[] Of(string text) => Array.ConvertAll(Find(text), number => (float)number);

    private sbyte[] Find(string text) => vectors.TryGetValue(Key(text), out var vector)
        ? vector
        : throw new KeyNotFoundException($"No saved vector for a text of {text.Length} characters. It changed after the run.");

    private static sbyte[] Pack(float[] vector)
    {
        var largest = vector.Max(Math.Abs);
        return Array.ConvertAll(vector, number => (sbyte)Math.Round(number / largest * 127));
    }

    private static string Key(string text) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)).AsSpan(0, KeyBytes));
}
