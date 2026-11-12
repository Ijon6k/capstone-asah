import asyncio
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

from app.core.assistant import (  # noqa: E402
    is_explicit_handoff_request,
    match_greeting_or_thanks,
    process_customer_query,
)


class AssistantIntentGuardTest(unittest.TestCase):
    def test_short_greetings_do_not_trigger_handoff(self) -> None:
        for phrase in ["halo", "Halo!", "hai", "hi", "p", "tes", "pagi", "malam", "permisi", "makasih", "oke"]:
            self.assertFalse(is_explicit_handoff_request(phrase.lower()), f"False handoff on {phrase}")
            matched = match_greeting_or_thanks(phrase.lower(), channel="WHATSAPP")
            self.assertIsNotNone(matched, f"Greeting/thanks should match {phrase}")
            self.assertFalse(matched["handoffTriggered"])
            self.assertNotIn("**", matched["reply"])

    def test_explicit_handoff_and_no_substring_false_positive(self) -> None:
        self.assertTrue(is_explicit_handoff_request("0"))
        self.assertTrue(is_explicit_handoff_request("admin"))
        self.assertTrue(is_explicit_handoff_request("tolong sambungkan ke admin"))
        self.assertTrue(is_explicit_handoff_request("mau ngobrol dengan cs"))
        # Substring "orang" atau kata "bantuan" biasa tidak boleh mengunci ke admin
        self.assertFalse(is_explicit_handoff_request("laptop orang tua saya rusak"))
        self.assertFalse(is_explicit_handoff_request("butuh bantuan cek jadwal besok"))

    def test_process_customer_query_ignores_raw_ml_human_handoff_on_normal_chat(self) -> None:
        async def run_checks() -> None:
            with patch("app.core.assistant.model_manager.predict_intent", return_value={"success": True, "intent": "HUMAN_HANDOFF"}):
                greeting_res = await process_customer_query("wa-test", "halo", channel="WHATSAPP")
                self.assertEqual(greeting_res["intent"], "GREETING")
                self.assertFalse(greeting_res["handoffTriggered"])

                with (
                    patch("app.core.assistant.try_llm_call", return_value=None),
                    patch("app.core.assistant.call_internal_faq", return_value=[]),
                    patch("app.core.assistant.find_knowledge_answer", return_value=None),
                ):
                    generic_res = await process_customer_query("wa-test", "laptop adik saya sering bluescreen", channel="WHATSAPP")
                    self.assertFalse(generic_res["handoffTriggered"])

                explicit_res = await process_customer_query("wa-test", "tolong sambungkan ke admin", channel="WHATSAPP")
                self.assertEqual(explicit_res["intent"], "HUMAN_HANDOFF")
                self.assertTrue(explicit_res["handoffTriggered"])
                self.assertIn("/reset", explicit_res["reply"])

        asyncio.run(run_checks())


if __name__ == "__main__":
    unittest.main()

