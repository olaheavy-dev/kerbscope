# Check sign-in tokens, switched off (#568)

Step 3 of the [accounts plan](2026-12-30-accounts.md). The API can now tell who is signed in, from the token that Neon gives a person for 15 minutes. It stays off until step 7.

## What changes

- With no setting, everything works as before: each call about saved cars answers 401, and Neon is never asked.
- With `NeonAuth__BaseUrl`, a good token makes the person the owner of what they save. The owner is the token's `sub`, Neon's user id. The email address and the name in the token go nowhere.
- `SignIn.OwnerIdAsync` replaces the function in `Program.cs` that read the test user. The calls about saved cars ask it, and nothing else does.

## Who does what

| Part | Work |
| --- | --- |
| Microsoft's `JwtBearer` 11.0.1 | Reads the token. Checks the kind of signature, the issuer, the audience and the times |
| `NeonKeyList` | Fetches the list of keys, keeps it, and decides when to ask again |
| `SignIn` | Reads the role and the user id |
| `Ed25519Key`, with `NSec.Cryptography` 26.4.0 | Answers one question: did this key sign these bytes? To change the package or the kind of signature, change this class |
| `Microsoft.Bcl.Cryptography` 11.0.1 | Named only because `JwtBearer` brings in an older one with a known fault |

## Choices

| Point | Choice |
| --- | --- |
| Where the token is checked | Inside each call about saved cars, after the visitor's limit. ASP.NET Core runs its default check on every call, so the default is `NoSignInYet`, which does nothing |
| Clock difference | 30 seconds, enough for two clocks that a time server sets. Microsoft's own value of 5 minutes is a third of a token's life |
| End time | Required |
| Role | Exactly `"authenticated"`, as one text. Neon also signs a token for [anybody who asks](https://neon.com/docs/data-api/access-control), with no sign-in and the role `"anonymous"`, so a good signature alone says nothing. A person whose role at Neon is changed, such as to `"admin"`, is refused too |
| User id | One text of 1 to 128 plain letters, figures and signs, with no space. Anything else is refused, also the number 5, or `"5"` and 5 would be one person |
| A name that is twice in the token | Refused, because two programs could read two different values |
| Size of a token | 8 KB at most |
| The key list | 5 seconds for the whole answer, 64 KB at most, no redirects, no second try. A failure is remembered for 5 seconds |
| Age of the key list | After 1 hour it is read again, with nobody waiting. After 2 hours it is never used: the next call reads it first, and is refused when it cannot. So a removed key works for 2 hours at most, and while people use the site, a failure at Neon of less than an hour signs nobody out. On a quiet site the list can be nearly 2 hours old when the failure starts, and then people are refused sooner |
| A list with no usable key | No key is good, at once. An answer that is not a key list counts as a failure |
| Why not Microsoft's `ConfigurationManager` | It goes on with the old list for as long as Neon fails, and gives it once more after a quiet night |
| An unknown key id | Refused, and the list is read again, at most once a minute for all visitors together. A bad signature, issuer, audience or time does not ask |
| The test user of our own testing | With the setting it counts nowhere, not even in Testing. Without the setting it counts only in Development and Testing, as before. No call can have both |
| `/mcp` | Unchanged: off on the live site. If it is turned on there, it refuses a sign-in token too |
| Refused | 401 with an empty answer. The log gets the kind of fault only, at most one line a minute for each kind |
| ASP.NET Core's own lines about sign-in | Never made for the token check: its code gets no log. They would hold the token's issuer and key id, which can be any text. No log setting can turn them on |

**For step 4:** after Neon changes its key, the first call with the new key is refused and a later one works. Anybody can use up the one question of that minute with a made-up key id. So for up to a minute after a key change, people with a good token can be refused. After a 401 the web server must say "try again in a minute", and never "signed out".

## Tests

`SignInTokenTests` runs the real API against a stand-in for Neon with keys of its own. Every person is made up. Each check was taken out once, and its test failed.

| Criterion | Test |
| --- | --- |
| Off: as today | `WithNoSetting_NobodyIsSignedIn_AndNothingIsFetched`, and the tests that were there |
| A good token, and only the id is kept | `AGoodToken_MakesThePersonTheOwner_ByTheirIdOnly`, `OnlyTheUserId_IsTakenFromAToken` |
| Two people at the same time | `TwoPeopleAtTheSameTime_EachGetTheirOwnCars` |
| The trial's table | `ABadToken_IsRefused_AndAGoodOneStillWorks`, `TheExampleInTheStandard_IsAccepted` |
| How long a list is used | `AnEmptyKeyList_...`, `AfterAQuietNight_...`, `AfterAnHour_...`, `AShortOutage_SignsNobodyOut_AndALongOneRefusesEverybody` |
| Only an unknown key id asks again | `OnlyAnUnknownKeyId_AsksForTheListAgain_AndAtMostOnceAMinute` |
| A key change, a list that fails or hangs, few fetches | `ANewKey_...`, `WithNoGoodKeyList_...`, `WhileNeonHangs_...`, `ManyUnknownKeyIds_...`, `AVisitorWhoLeaves_...` |
| Other calls answer with any token | `EveryOtherCall_AnswersWithAnyToken_AndNeverAsksNeon` |
| The test user | `WithTheSetting_TheTestUserIsNobody_InOurOwnTestingToo`, `OnTheLiveServer_OnlyARealTokenCounts` |
| `/mcp` | `AGoodToken_DoesNotOpenTheToolsForOtherAssistants` |
| Visitor limits | `EveryCallAboutSavedCars_AsksForAGoodToken_AndHasAVisitorLimit`, `ManyBadTokensOfOneVisitor_MeetTheVisitorLimit_BeforeTheCheck` |
| Nothing in a log, a trace, a count or an answer | `ASignInToken_LeavesNothingInLogsTracesOrAnswers` |
| A wrong setting | `AWrongSetting_StopsTheStart_AndNamesItWithoutItsValue` |

There is no page yet, so the journey test comes with step 4.

## What infra fills in, at step 7 and not before

| Setting | Value |
| --- | --- |
| `NeonAuth__BaseUrl` | The address of Neon's auth service, with its path. Not a secret |

- `compose.production.yaml` must pass it to `kerbscope-api`. It does not yet.
- The API must be able to reach that host over https.
- The server's clock must be set by a time server.

## Not certain

- We have not seen a real token from Neon. Its form comes from [Neon's page](https://neon.com/docs/auth/guides/plugins/jwt). Before accounts open, on a Neon test branch:
  - the token of a real person who signed in must be accepted
  - a real token from `GET /token/anonymous` must be refused.
- Neon's pages show the role `"authenticated"` for a person who signed in, and name no other role for a normal person. The first of the two tries proves it.
- Whether Ed25519 stays safe is in the accounts plan. That check of the news also comes before step 7.
