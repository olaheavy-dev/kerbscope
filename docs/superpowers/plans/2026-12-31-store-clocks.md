# The same clock for saves and provider waits (#580)

The two case stores each read the machine time for saving a car and for saving a conversation. GovUkRequest also reads it when the retry header is a date. That leaves these times outside the clock the API supplies.

1. Set the test server's clock and save a case after the question. Keep the time of the question and check the save time separately.
2. Return a retry date from a stand-in provider. Both the reply and the shared wait must use the supplied clock. Keep relative delays unchanged.
3. Pass the registered clock to both stores and the provider clients. Check the database with disposable data. Leave the system clock as the default for callers outside the API.

Before the change, the four saved conversation cases used 31 December instead of the test date of 30 December. A date 90 seconds ahead of the test clock gave a wait of 60 seconds. A relative wait of 90 seconds already worked.
