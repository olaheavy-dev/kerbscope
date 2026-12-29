# Require both vehicle services (#404)

The owner approved the overlap with batch 2: "Yes, coordinate the small change (Recommended). This keeps both key checks together and limits overlap." See the [notice](https://github.com/olaheavy-dev/kerbscope/issues/256#issuecomment-8187386432).

1. Supply dummy settings for both services in the live test fixture. Remove each required setting in turn and try empty values and spaces. Confirm the old startup check misses them.
2. Keep the existing checks for no keys and the DVLA test service. Stop if either service is incomplete. Name the setting without showing a value.
3. Keep the made-up cars in development and testing. Check the guide, the acceptance suite and `make check`.
