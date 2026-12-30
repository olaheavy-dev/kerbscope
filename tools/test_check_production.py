"""Check the production file using example settings only."""

import copy
import json
import os
import unittest

from check_production import FILE, NO_LANGFUSE, check_file, compose, file_problems

SETTINGS = {"KERBSCOPE_API_IMAGE": "api:example", "KERBSCOPE_WEB_IMAGE": "web:example", "KERBSCOPE_SECRETS": "/example"}


def resolved(**settings: str) -> dict:
    env = SETTINGS | NO_LANGFUSE | settings
    return json.loads(compose("--file", str(FILE), "config", "--format", "json", env=env).stdout)


class ServiceLimits(unittest.TestCase):
    def test_each_service_keeps_its_documented_memory_limit(self):
        config = resolved()
        self.assertEqual(file_problems(config), [])
        for name, service in config["services"].items():
            limit = int(service["mem_limit"])
            for changed in (limit // 2, limit * 2):
                with self.subTest(service=name, limit=changed):
                    trial = copy.deepcopy(config)
                    trial["services"][name].update(mem_limit=changed, memswap_limit=changed)
                    self.assertTrue(any(name in problem and "memory limit" in problem
                                        for problem in file_problems(trial)))


class LangfuseKey(unittest.TestCase):
    def test_with_no_key_file_there_is_no_key_and_nothing_to_make(self):
        config = resolved()
        self.assertEqual(config["secrets"]["Langfuse__SecretKey"]["file"], os.devnull)
        self.assertEqual(file_problems(config), [])
        self.assertEqual(check_file(), [])

    def test_a_key_file_and_a_project_id_are_taken(self):
        config = resolved(KERBSCOPE_LANGFUSE_KEY_FILE="/example/key", KERBSCOPE_LANGFUSE_PROJECT_ID="made-up-project")
        self.assertEqual(config["secrets"]["Langfuse__SecretKey"]["file"], "/example/key")
        api = config["services"]["kerbscope-api"]["environment"]
        self.assertEqual(api["Langfuse__ProjectId"], "made-up-project")
        self.assertEqual(api["Langfuse__BaseUrl"], "https://cloud.langfuse.com")

    def test_a_key_file_that_every_server_must_have_is_a_problem(self):
        config = copy.deepcopy(resolved())
        config["secrets"]["Langfuse__SecretKey"]["file"] = "/example/Langfuse__SecretKey"
        self.assertEqual(len(file_problems(config)), 1)


if __name__ == "__main__":
    unittest.main()
