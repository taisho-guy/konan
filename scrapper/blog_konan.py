import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from . import base_handler as bh


def process_entry(session, save_dir, entry_url, seen_urls):
    if entry_url in seen_urls:
        return False
    seen_urls.add(entry_url)

    try:
        det = session.get(entry_url, timeout=15)
        d_soup = BeautifulSoup(det.content, "html.parser")

        title_tag = d_soup.select_one(".entry-header")
        date_tag = d_soup.select_one(".date-header")
        content = d_soup.select_one(".entry-content")

        if not title_tag or not content:
            return False

        title = title_tag.text.strip()
        date_s = date_tag.text.strip() if date_tag else "1970年1月1日"

        return bh.save_content(save_dir, title, date_s, content)
    except Exception as e:
        bh.log(f"    ❌ Error processing {entry_url}: {e}")
        return False


def run_blog_scraper():
    url = "https://edunet002.synapse-blog.jp/konan/"
    save_dir = "contents/blog"
    session = bh.create_session()
    seen_urls = set()

    bh.log(f"🚀 Starting Blog Sync")
    page = 1
    with ThreadPoolExecutor(max_workers=5) as executor:
        while True:
            try:
                res = session.get(f"{url}?p={page}", timeout=15)
                if res.status_code != 200:
                    break

                soup = BeautifulSoup(res.content, "html.parser")
                entries = soup.select(".entry-header a")
                if not entries:
                    break

                futures = []
                for entry in entries:
                    entry_url = urljoin(url, entry["href"])
                    futures.append(
                        executor.submit(
                            process_entry, session, save_dir, entry_url, seen_urls
                        )
                    )

                results = [f.result() for f in as_completed(futures)]

                if not any(results):
                    bh.log(f"✅ Blog: Sync point reached (Page {page}).")
                    return

                page += 1
                time.sleep(0.5)
            except Exception as e:
                bh.log(f"  ❌ Error in Blog loop: {e}")
                break


if __name__ == "__main__":
    run_blog_scraper()
