# Wait for the test log collector (#461)

The [failed CI job](https://github.com/olaheavy-dev/kerbscope/actions/runs/52562795748/job/162634153250) missed the DVSA warning in the refused gRPC case. It did not report a number plate. The eleven existing tests passed locally.

## Reproduction and plan

1. Drop the first log delivery to each test collector. With the original test this reproduced the 60 second timeout for DVLA. Starting the web server proves it is listening. It does not prove that a message from the app reached it. Flushing the queue again could not replay the lost delivery. The CI log does not establish why its own warning went missing.
2. In the detailed tests, send a harmless trace level log through the app before the requests. Retry only that marker until the collector has it. Fail separately if it never arrives. The original checks still need the provider name and still search the full log, trace and metric data. Tests using the normal log level do not enable trace messages.
3. Repeat the lost delivery trial. Put a made-up plate in a log once and verify the test fails. Remove both trial changes. Run the refused gRPC case 50 times under load, then run the full check.

## Evidence

The lost delivery trial passed with the readiness check. Adding the made-up plate to the marker then failed the original empty collection assertion with `MK15 CLI`. Neither trial change is part of the fix.

With the trial changes removed, the refused gRPC case passed 50 consecutive runs. Two CPU workers ran throughout and stopped afterwards. Each run started a new test process and checked all three failing providers.

See the [OpenTelemetry .NET 1.15.3 batch processor](https://github.com/open-telemetry/opentelemetry-dotnet/blob/core-1.15.3/src/OpenTelemetry/BatchExportProcessor.cs).
