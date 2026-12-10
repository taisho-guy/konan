import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from . import base_handler as bh


def run_about_scraper():
    base_url = "https://edunet002.synapse-blog.jp/konan/"
    save_dir = "contents/about"
    session = bh.create_session()

    print(f"🚀 [About] Sequential update check starting...")
    targets = [
        {"url": f"{base_url}about/", "title": "学校紹介", "date": "2024-04-01"},
        {"url": f"{base_url}greeting/", "title": "校長挨拶", "date": "2024-04-01"},
    ]

    for t in targets:
        if not bh.should_fetch(session, t["url"], save_dir, t["title"]):
            continue

        try:
            res = session.get(t["url"], timeout=10)
            soup = BeautifulSoup(res.content, "html.parser")
            content = soup.select_one(".entry-content")
            if content:
                bh.save_content(
                    save_dir, t["title"], t["date"], content, is_static=True
                )
        except Exception as e:
            bh.log(f"    ❌ Error fetching {t['title']}: {e}")


if __name__ == "__main__":
    run_about_scraper()
