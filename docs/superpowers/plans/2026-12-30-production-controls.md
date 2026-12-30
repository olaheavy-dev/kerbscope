# Check the production limits (#423)

The [production guide](../../architecture/PRODUCTION.md#the-parts) lists the memory limit of each service. The production file has those limits. The check compares the exact value for the two servers only. For the database step it checks that the memory and swap settings agree and are positive.

1. Start with the resolved production file and example values. In memory, vary both settings together for each service. A change in either direction must fail. Keep the unchanged file as the passing case.
2. Check each service against its documented limit. Only the two servers need a health check. The database step runs once and exits.
3. Run the production checks and the full project check. Leave the release settings alone. Record the scope in the [handover](../../planning/status.md).

**Finding (P2, check coverage).** On `a307822c`, `ServiceLimits.test_each_service_keeps_its_documented_memory_limit` failed for the database step at half and twice the documented value. The same trials for the servers passed. No deployed value needs changing.
