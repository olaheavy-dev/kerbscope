# Scotland's time limit in the chat answer (issue #221)

**What changes:** the chat's rights answer says "usually 6 years ... or 5 years in Scotland" and names the law for each. The rights page already said so.

## Cases and tests

| Case | Test |
|---|---|
| More than six months after the purchase | `JevVerifiersTests.cs` |

## Docs checked

- [Limitation Act 1980, section 5](https://www.legislation.gov.uk/ukpga/1980/58/section/5)
- [Limitation (Northern Ireland) Order 1989, article 4](https://www.legislation.gov.uk/nisi/1989/1339/article/4)
- [Prescription and Limitation (Scotland) Act 1973, section 6](https://www.legislation.gov.uk/ukpga/1973/52/section/6)

## Checks

`make check`, a fresh review, then `@codex review`.
