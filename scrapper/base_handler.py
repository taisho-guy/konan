import os
import re
import sys
import threading
from datetime import datetime
from email.utils import parsedate_to_datetime

import requests
from markdownify import markdownify as md

# --- DOD: Data Context ---
_print_lock = threading.Lock()
_file_lock = threading.Lock()


def create_session():
    session = requests.Session()
    session.headers.update(
        {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
    )
    return session


def log(message):
    with _print_lock:
        print(message)
        sys.stdout.flush()


def clean_filename(filename):
    return re.sub(r'[\\/*?:"<>|]', "", filename).strip().replace(" ", "_")


def should_fetch(session, url, save_dir, title):
    filename = f"{clean_filename(title)}.md"
    filepath = os.path.join(save_dir, filename)

    if not os.path.exists(filepath):
        return True

    try:
        res = session.head(url, timeout=5)
        remote_lm = res.headers.get("Last-Modified")
        if remote_lm:
            remote_ts = parsedate_to_datetime(remote_lm).timestamp()
            local_ts = os.path.getmtime(filepath)
            if remote_ts <= local_ts:
                return False
    except Exception:
        pass
    return True


def save_content(save_dir, title, date_str, content_html, is_static=False):
    with _file_lock:
        try:
            date_part = (
                re.sub(r"\(.\)", "", date_str)
                .replace(" ", "")
                .replace("年", "-")
                .replace("月", "-")
                .replace("日", "")
            )
            dt = datetime.strptime(date_part, "%Y-%m-%d")

            os.makedirs(save_dir, exist_ok=True)
            base_name = clean_filename(title)

            markdown_text = md(str(content_html), heading_style="ATX").strip()
            filepath = os.path.join(save_dir, f"{base_name}.md")

            if os.path.exists(filepath):
                with open(filepath, "r", encoding="utf-8") as f:
                    if f.read() == markdown_text:
                        return False

            if not is_static:
                counter = 1
                while os.path.exists(filepath):
                    if (
                        datetime.fromtimestamp(os.path.getmtime(filepath)).date()
                        == dt.date()
                    ):
                        break
                    filepath = os.path.join(save_dir, f"{base_name}_{counter}.md")
                    counter += 1

            with open(filepath, "w", encoding="utf-8") as f:
                f.write(markdown_text)

            ts = dt.timestamp()
            os.utime(filepath, (ts, ts))
            return True
        except Exception as e:
            log(f"  ⚠️ Error saving {title}: {e}")
            return False
