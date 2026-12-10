import re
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
        soup = BeautifulSoup(res.text, "html.parser")
        content_box = soup.select_one(".entry-content")
        if not content_box:
            return False

        content_html = resolve_absolute_urls(str(content_box), base_url)
        return bh.save_content(save_dir, item["title"], item["date"], content_html)
    except Exception as e:
        bh.log(f"  ❌ Error processing {item['title']}: {e}")
        return False


def run_reunion_scraper():
    index_url = "https://konan-alumni.org/news/"
    save_dir = "contents/reunion"
    session = bh.create_session()

    bh.log(f"🚀 [Reunion] Scanning: {index_url}")

    try:
        res = session.get(index_url, timeout=15)
        soup = BeautifulSoup(res.text, "html.parser")

        items = []
        for article in soup.select("article"):
            title_tag = article.select_one(".entry-title a")
            date_tag = article.select_one(".published")
            if title_tag and date_tag:
                items.append(
                    {
                        "title": title_tag.text.strip(),
                        "url": title_tag["href"],
                        "date": date_tag.text.strip(),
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
        bh.log(f"❌ Error in Reunion: {e}")


if __name__ == "__main__":
    run_reunion_scraper()
