import json
import os
import re
import sys
import threading
from datetime import date, datetime, time
from email.utils import parsedate_to_datetime

import requests
from markdownify import markdownify as md

# --- DOD: Data Context ---
_print_lock = threading.Lock()
_file_lock = threading.Lock()
_FRONT_MATTER_DATE = re.compile(r"^date = (\d{4}-\d{2}-\d{2})$", re.MULTILINE)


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


def render_front_matter(title: str, entry_date: date) -> str:
    """Zola の TOML front matter を生成する。"""
    return f"+++\ntitle = {json.dumps(title, ensure_ascii=False)}\ndate = {entry_date.isoformat()}\n+++\n\n"


def read_entry_date(filepath: str) -> date | None:
    """保存済み Markdown の front matter から日付を取得する。"""
    with open(filepath, "r", encoding="utf-8") as f:
        found = _FRONT_MATTER_DATE.search(f.read(512))
    return date.fromisoformat(found.group(1)) if found else None


def should_fetch(session, url, save_dir, title):
    filename = f"{clean_filename(title)}.md"
    filepath = os.path.join(save_dir, filename)

    if not os.path.exists(filepath):
        return True

    try:
        entry_date = read_entry_date(filepath)
        res = session.head(url, timeout=5)
        remote_lm = res.headers.get("Last-Modified")
        if entry_date and remote_lm:
            remote_ts = parsedate_to_datetime(remote_lm).timestamp()
            local_ts = datetime.combine(entry_date, time.min).timestamp()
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
            document = render_front_matter(title.strip(), dt.date()) + markdown_text
            filepath = os.path.join(save_dir, f"{base_name}.md")

            if os.path.exists(filepath):
                with open(filepath, "r", encoding="utf-8") as f:
                    if f.read() == document:
                        return False

            if not is_static:
                counter = 1
                while os.path.exists(filepath):
                    if read_entry_date(filepath) == dt.date():
                        break
                    filepath = os.path.join(save_dir, f"{base_name}_{counter}.md")
                    counter += 1

            with open(filepath, "w", encoding="utf-8") as f:
                f.write(document)
            return True
        except Exception as e:
            log(f"  ⚠️ Error saving {title}: {e}")
            return False
