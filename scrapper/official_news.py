import os
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from . import base_handler as bh


def resolve_absolute_urls(html_content, base_url):
    soup = BeautifulSoup(html_content, "html.parser")
    for tag in soup.find_all(["a", "img", "link", "script", "iframe"]):
        for attr in ["href", "src"]:
            if tag.has_attr(attr) and not tag[attr].startswith(
                ("http", "data:", "#", "mailto:", "tel:")
            ):
                tag[attr] = urljoin(base_url, tag[attr])
    return str(soup)


def process_item(session, save_dir, item, base_url):
    if not bh.should_fetch(session, item["url"], save_dir, item["title"]):
        return False

    try:
        res = session.get(item["url"], timeout=10)
        res.encoding = res.apparent_encoding
        content_html = resolve_absolute_urls(res.text, base_url)
        return bh.save_content(
            save_dir, item["title"], item["date"], content_html, is_static=True
        )
    except Exception as e:
        bh.log(f"  ❌ Error processing {item['title']}: {e}")
        return False


def run_official_scraper():
    index_url = "http://www.edu.pref.kagoshima.jp/sh/konan/docs/"
    save_dir = "contents/news"
    session = bh.create_session()

    bh.log(f"🚀 [OfficialNews] Scanning: {index_url}")

    try:
        res = session.get(index_url, timeout=15)
        res.encoding = res.apparent_encoding
        soup = BeautifulSoup(res.text, "html.parser")

        items = []
        for row in soup.select("table tr"):
            cols = row.select("td")
            if len(cols) >= 3:
                a_tag = cols[0].select_one("a")
                if a_tag:
                    items.append(
                        {
                            "title": a_tag.text.strip(),
                            "url": urljoin(index_url, a_tag["href"]),
                            "date": cols[1].text.strip(),
                        }
                    )

        with ThreadPoolExecutor(max_workers=5) as executor:
            futures = [
                executor.submit(process_item, session, save_dir, item, index_url)
                for item in items
            ]
            for f in as_completed(futures):
                pass
    except Exception as e:
        bh.log(f"❌ Error in OfficialNews: {e}")


if __name__ == "__main__":
    run_official_scraper()
