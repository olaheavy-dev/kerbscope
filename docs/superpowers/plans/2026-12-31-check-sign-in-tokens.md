# Check sign-in tokens, switched off (#568)

Step 3 of the [accounts plan](2026-12-30-accounts.md). The API can now tell who is signed in, from the token that Neon gives a person for 15 minutes. It stays off until step 7.

## What changes

- With no setting, everything works as before: each call about saved cars answers 401, and Neon is never asked.
- With `NeonAuth__BaseUrl`, a good token makes the person the owner of what they save. The owner is the token's `sub`, Neon's user id. The email address and the name in the token go nowhere.
- `SignIn.OwnerIdAsync` replaces the function in `Program.cs` that read the test user. The calls about saved cars ask it, and nothing else does.

## Who does what

| Part | Work |
| --- | --- |
| Microsoft's `JwtBearer` 11.0.1 | Reads the token. Checks the kind of signature, the issuer, the audience and the times. Keeps the list of keys |
| `NeonKeyList` | Fetches the list, and remembers a failure for 5 seconds |
| `Ed25519Key`, with `NSec.Cryptography` 26.4.0 | Answers one question: did this key sign these bytes? To change the package or the kind of signature, change this class |
| `Microsoft.Bcl.Cryptography` 11.0.1 | Named only because `JwtBearer` brings in an older one with a known fault |

## Choices

| Point | Choice |
| --- | --- |
| Where the token is checked | Inside each call about saved cars, after the visitor's limit. ASP.NET Core runs its default check on every call, so the default is `NoSignInYet`, which does nothing |
| Clock difference | 30 seconds, enough for two clocks that a time server sets. Microsoft's own value of 5 minutes is a third of a token's life |
| End time | Required |
| User id | 1 to 128 plain letters, figures and signs, with no space. Anything else is refused |
| Size of a token | 8 KB at most |
| The key list | 5 seconds for the whole answer, 64 KB at most, no redirects, no second try. Read again each hour, so a key that Neon removed stops within about an hour |
| An unknown key id | Refused, and the list is read again, at most once a minute |
| The test user of our own testing | With the setting it counts nowhere, not even in Testing. Without the setting it counts only in Development and Testing, as before. No call can have both |
| `/mcp` | Unchanged: off on the live site. If it is turned on there, it refuses a sign-in token too |
| Refused | 401 with an empty answer. The log gets the kind of fault only, at most one line a minute for each kind |
| ASP.NET Core's own lines about sign-in | Turned off when sign-in is on, because they hold the reason with parts of the token |

**For step 4:** after Neon changes its key, the first call with the new key is refused and a later one works. So the web server should ask once more before it tells a person that they are signed out.

## Tests

`SignInTokenTests` runs the real API against a stand-in for Neon with keys of its own. Every person is made up. Each check was taken out once, and its test failed.

| Criterion | Test |
| --- | --- |
| Off: as today | `WithNoSetting_NobodyIsSignedIn_AndNothingIsFetched`, and the tests that were there |
| A good token, and only the id is kept | `AGoodToken_MakesThePersonTheOwner_ByTheirIdOnly`, `OnlyTheUserId_IsTakenFromAToken` |
| Two people at the same time | `TwoPeopleAtTheSameTime_EachGetTheirOwnCars` |
| The trial's table | `ABadToken_IsRefused_AndAGoodOneStillWorks`, `TheExampleInTheStandard_IsAccepted` |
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

- We have not seen a real token from Neon. Its form comes from [Neon's page](https://neon.com/docs/auth/guides/plugins/jwt). One real sign-in on a Neon test branch must prove it before step 7.
- Whether Ed25519 stays safe is in the accounts plan. That check of the news also comes before step 7.
