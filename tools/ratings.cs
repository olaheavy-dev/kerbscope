#:project ../backend/src/Kerbscope.Infrastructure/Kerbscope.Infrastructure.csproj

// Prints what people said to "Was this helpful?" (#281): for each topic, the number of ratings, the share of
// "Yes" and the count of each reason. It reads the database in ConnectionStrings__kerbscope and changes nothing
// in it, except that it makes the empty tables if they are not there.
//
//   make ratings
using Kerbscope.Core.Interfaces;
using Kerbscope.Infrastructure.Persistence;

var connectionString = Environment.GetEnvironmentVariable("ConnectionStrings__kerbscope");
if (string.IsNullOrWhiteSpace(connectionString))
{
    Console.Error.WriteLine("Set ConnectionStrings__kerbscope to the database with the ratings.");
    return 1;
}

await using var store = new PostgresAnswerRatingStore(connectionString);
Console.WriteLine(RatingReport.Write(await store.ReadAllAsync()));
return 0;
