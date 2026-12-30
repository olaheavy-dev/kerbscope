# No number plate that could belong to a real car in this public repository (#548), auto-included by Makefile.

CHECKS += check-plates
FAST_CHECKS += check-plates

.PHONY: check-plates

check-plates: ## Fail on a number plate that could belong to a real car. Names the file and line, never the plate
	@python3 -B -m unittest discover -q -s tools -p 'test_check_plates.py'
	@tools/check_plates.py
