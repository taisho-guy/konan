from .base_handler import BaseHandler
from bs4 import BeautifulSoup
from urllib.parse import urljoin
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

class BlogScraper(BaseHandler):
    def __init__(self):
        super().__init__()
        self.url = "https://edunet002.synapse-blog.jp/konan/"
        self.save_dir = "contents/blog"
        self._seen_urls: set = set()

    def process_entry(self, entry_url):
        try:
            # タイトルが不明な段階ではHEADチェックが難しいが、
            # ここでは詳細ページを取得しないとタイトルが分からない構造のため、
            # 一旦GETしてからsave_contentの重複チェックに任せるか、
            # あるいはURLベースのキャッシュ機構が必要。
            det = self.session.get(entry_url, timeout=15)
            d_soup = BeautifulSoup(det.content, 'html.parser')
            
            title_tag = d_soup.select_one('.entry-header')
            date_tag = d_soup.select_one('.date-header')
            content = d_soup.select_one('.entry-content')
            
            if not title_tag or not content: return True

            title = title_tag.text.strip()
            date_s = date_tag.text.strip() if date_tag else "1970年1月1日"
            
            # タイトル判明後に再度チェック（念のため）
            # ただし、すでにGETしているので帯域節約にはならないが、書き込み防止にはなる
            # Blogは一覧ページにタイトルがないため、このフローが限界
            
            return self.save_content(self.save_dir, title, date_s, content)
        except Exception as e:
            self.log(f"    ❌ Error processing {entry_url}: {e}")
            return True

    def run(self):
        self.log(f"🚀 Starting Blog Sync")
        page = 1
        with ThreadPoolExecutor(max_workers=5) as executor:
            while True:
                try:
                    res = self.session.get(f"{self.url}?p={page}", timeout=15)
                    if res.status_code != 200: break

                    soup = BeautifulSoup(res.content, 'html.parser')
                    entries = soup.select('.entry-header a')
                    if not entries: break

                    futures = []
                    for entry in entries:
                        entry_url = urljoin(self.url, entry['href'])
                        futures.append(executor.submit(self.process_entry, entry_url))
                    
                    # ページ内の全タスク完了を待機し、結果を確認
                    results = [f.result() for f in as_completed(futures)]
                    
                    # 全てが重複（False）だった場合、同期完了とみなす
                    if not any(results):
                        self.log(f"✅ Blog: Sync point reached (Page {page}).")
                        return

                    page += 1
                    time.sleep(0.5)
                except Exception as e:
                    self.log(f"  ❌ Error in Blog loop: {e}")
                    break