# Check formatting before push (#236)

1. Put a temporary JSON file with a formatting mistake in the frontend. Verify that the old quick frontend check misses it.
2. Include the existing format command in the quick check. See the same file fail, then remove the temporary file and check again.
3. Run `make check` and mark the PR as a template candidate. Leave the shared template alone.
