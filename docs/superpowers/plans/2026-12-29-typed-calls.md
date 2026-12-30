# Typed vehicle checks and assistant answers (#182)

At `4d59da18`, sample cars, quote checks and rights checks already used the generated client. The car audit already described its reply. The assistant run did not. A successful empty audit caused a JSON syntax error in the original client.

1. Declare the result of the assistant run with [ASP.NET Core response metadata](https://learn.microsoft.com/aspnet/core/fundamentals/openapi/include-metadata?view=aspnetcore-11.0). Build the local API, export its OpenAPI document, stop it and run `make api-types`.
2. Use the [typed client](https://openapi-ts.dev/openapi-fetch/) for both ordinary requests through the existing proxy. Keep the streamed answer on fetch for incremental reads. A missing stream still falls back to the typed run. Send the two default flags that the schema requires.
3. Keep the page types for older servers. Map the generated results into them without a response cast. Check integer strings before using them. Check empty results, refusal messages, cancellation and the fallback. Test the chat with the same client library and a local stand-in for the network.
4. Run type checking and the full suite. No change to page design or product wording.
