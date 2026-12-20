"""Run from backend/:  python -m pytest tests -q"""

import array
import io
import json
import sys
import unittest
import wave
from datetime import timedelta
from pathlib import Path
from unittest.mock import Mock, patch

import requests

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

import extractor as ex  # noqa: E402


def day(offset: int) -> str:
    return (ex.today_ist() + timedelta(days=offset)).isoformat()


def sample(name: str) -> dict:
    path = BACKEND / "sample_visits" / f"{name}.json"
    return ex.rule_based_extract(json.loads(path.read_text(encoding="utf-8"))["transcript"])


def keys(**values):
    """Set the module's keys for one test, whatever backend/.env holds."""
    settings = {"OPENAI_API_KEY": "", "SARVAM_API_KEY": "", "STT_PROVIDER": "", **values}
    return patch.multiple(ex, **settings)


def wav(seconds: float, rate: int = 16000) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(array.array("h", (i // rate for i in range(int(seconds * rate)))).tobytes())
    return buffer.getvalue()


class RuleBasedTests(unittest.TestCase):
    def test_good_visit_sample(self):
        result = sample("visit_01")
        self.assertEqual(result["client_name"], "Sharma General Store")
        self.assertEqual(result["promised"]["order_items"], "20 cartons classic SKU")
        self.assertIsNotNone(result["promised"]["payment_due_date"])
        self.assertEqual(result["missing_info"], ["Payment amount not mentioned"])
        self.assertEqual((result["sentiment"], result["risk_alert"]), ("Positive", None))

    def test_payment_due_today_sample(self):
        result = sample("visit_02")
        self.assertEqual(result["client_name"], "Verma Kirana Store")
        self.assertEqual(
            result["promised"],
            {"order_items": "10 cartons premium SKU", "payment_amount": 15000, "payment_due_date": day(0)},
        )
        self.assertEqual(result["sentiment"], "At-Risk")
        self.assertIn("₹15,000", result["whatsapp_draft"])

    def test_pronoun_is_not_a_shop_name(self):
        result = ex.rule_based_extract("Gupta ji se mila, unki dukaan badi hai.")
        self.assertEqual(result["client_name"], "Gupta General Store")

    def test_keywords_match_whole_words(self):
        self.assertEqual(ex.rule_based_extract("Gupta ji basically khush the.")["next_steps"], [])

    def test_payment_dates(self):
        for text, expected in {
            "Aaj Gupta ji se mila, sab theek hai.": None,
            "Aaj shaam tak clear kar denge.": day(0),
            "Aaj payment karenge.": day(0),
            "Aaj Gupta ji se mila, payment kal karenge.": day(1),
            "Delivery kal chahiye aur payment parso karenge.": day(2),
        }.items():
            got = ex.rule_based_extract(text)["promised"]["payment_due_date"]
            self.assertEqual(got, expected, text)

    def test_amounts(self):
        for text, expected in {
            "15 hazaar ka payment": 15000,
            "1.5 lakh denge": 150000,
            "Rs. 12,500 pending": 12500,
            "40 cartons chahiye": None,
        }.items():
            self.assertEqual(ex._extract_amount(text.lower()), expected, text)

    def test_denied_risk_is_not_a_risk(self):
        self.assertIsNone(ex.rule_based_extract("Koi complaint nahi hai.")["risk_alert"])

    def test_indian_number_format(self):
        self.assertEqual([ex._rupees(n) for n in (500, 15000, 128000, 12345678)],
                         ["₹500", "₹15,000", "₹1,28,000", "₹1,23,45,678"])


class TranscribeTests(unittest.TestCase):
    def stt(self, sarvam, openai, **settings):
        def provider(result, name):
            side = {"side_effect": result} if isinstance(result, Exception) else {"return_value": result}
            return Mock(__name__=name, **side)

        with keys(**{"OPENAI_API_KEY": "stub", "SARVAM_API_KEY": "stub", **settings}), patch.multiple(
            ex, _sarvam_stt=provider(sarvam, "sarvam"), _openai_stt=provider(openai, "openai")
        ):
            return ex.transcribe(b"audio", "a.webm")

    def test_no_key_never_invents_a_visit(self):
        with keys(), self.assertRaisesRegex(ex.TranscriptionError, "SARVAM_API_KEY"):
            ex.transcribe(b"audio", "a.webm")

    def test_fallback_silence_and_order(self):
        self.assertEqual(self.stt(ValueError(), "openai"), "openai")
        self.assertEqual(self.stt("", ValueError()), "")
        self.assertEqual(self.stt("sarvam", "openai"), "sarvam")
        self.assertEqual(self.stt("sarvam", "openai", STT_PROVIDER="openai"), "openai")
        self.assertEqual(self.stt("sarvam", "openai", STT_PROVIDER="mock"), ex.MOCK_TRANSCRIPT)
        with self.assertRaises(ex.TranscriptionError):
            self.stt(ValueError(), ValueError())

    def test_rejected_key_is_explained(self):
        error = requests.HTTPError(response=Mock(status_code=403, text=""))
        with self.assertRaisesRegex(ex.TranscriptionError, "key was rejected"):
            self.stt(error, error)

    def test_long_note_is_split_for_sarvam(self):
        chunks = ex._split_wav(wav(65))
        lengths = []
        for chunk in chunks:
            with wave.open(io.BytesIO(chunk)) as part:
                lengths.append(part.getnframes() / part.getframerate())
        self.assertTrue(all(length <= ex.MAX_CHUNK_SECONDS for length in lengths))
        self.assertAlmostEqual(sum(lengths), 65)

        with patch.object(ex, "_sarvam_stt_chunk", side_effect=lambda c, _: str(chunks.index(c))):
            self.assertEqual(ex._sarvam_stt(wav(65), "a.wav"), "0 1 2")

    def test_short_or_unreadable_audio_is_sent_whole(self):
        for audio in (wav(5), b"not a wav"):
            self.assertEqual(ex._split_wav(audio), [audio])


class ExtractTests(unittest.TestCase):
    def test_model_answer_is_cleaned(self):
        result = ex._finish(
            {"client_name": "null", "payment_amount": 0, "payment_due_date": "2026-02-31",
             "risk_alert": "Cheaper rival", "next_steps": [{"action": "Call", "due_date": "soon"}]},
            "Gupta ji",
        )
        self.assertEqual(result["client_name"], "Unknown Shop")
        self.assertEqual(set(result["promised"].values()), {None})
        self.assertEqual(result["next_steps"], [{"action": "Call", "due_date": None}])
        self.assertEqual(result["sentiment"], "At-Risk")

    def test_note_that_is_not_a_visit_is_refused(self):
        with self.assertRaises(ex.NotAVisitError):
            ex._finish({"is_visit_note": False}, "hello hello testing")

    def test_real_note_is_kept_even_if_the_model_doubts_it(self):
        for note in ("Rakesh store band tha aaj", "शर्मा जी की दुकान गया था"):
            result = ex._finish({"is_visit_note": False, "client_name": "Rakesh Store"}, note)
            self.assertEqual(result["client_name"], "Rakesh Store")

    def test_invented_payment_is_dropped_from_the_summary(self):
        data = {"visit_summary": "Ordered 5 cartons and promised to pay.", "order_items": "5 cartons Maggi"}
        self.assertEqual(
            ex._finish(data, "Gupta ji ne 5 carton Maggi maange")["visit_summary"], "Ordered 5 cartons Maggi."
        )
        kept = ex._finish(data, "Gupta ji ne 5 carton maange, payment kar denge")["visit_summary"]
        self.assertEqual(kept, data["visit_summary"])

    def test_delivery_without_an_order_is_dropped(self):
        steps = [{"action": a, "due_date": None} for a in ("Deliver any ordered goods if applicable", "Deliver samples")]
        kept = ex._finish({"next_steps": steps}, "Rajesh ji se 5000 mil gaye")["next_steps"]
        self.assertEqual([s["action"] for s in kept], ["Deliver samples"])
        kept = ex._finish({"next_steps": steps, "order_items": "5 cartons"}, "5 carton maange")["next_steps"]
        self.assertEqual(len(kept), 2)

    def test_day_words_become_dates(self):
        monday = (0 - ex.today_ist().weekday()) % 7 or 7
        for word, expected in {
            "today": day(0), "Tomorrow": day(1), "day after tomorrow": day(2), "monday": day(monday),
            "next week": day(7), "in 10 days": day(10), "2026-12-31": "2026-12-31",
            "2026-02-31": None, "soon": None, None: None,
        }.items():
            self.assertEqual(ex._resolve_date(word), expected, word)

    def test_hindi_script_without_a_model_is_an_error(self):
        with keys(), self.assertRaises(ex.ExtractionError):
            ex.extract("शर्मा जी की दुकान")


if __name__ == "__main__":
    unittest.main()
