# Send diagnostic data over HTTP and gRPC (#377)

1. Run the privacy checks against a local collector for each protocol. See the HTTP startup failure first.
2. Keep the log exporter independent of the app's logger when it opens an HTTP connection. Keep the existing settings and gRPC behaviour.
3. Require logs, traces and metrics at the collector. Check that the made-up plate, question and key stay out of them and that the test detects deliberate markers. Run `make check`.

The tests use local services only. There is no new page or browser journey.
