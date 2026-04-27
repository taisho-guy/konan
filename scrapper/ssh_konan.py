from .base_handler import BaseHandler
from bs4 import BeautifulSoup
from urllib.parse import urljoin
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

class SSHScraper(BaseHandler):
    """
    興南高校SSH(探究活動)ブログ用のスクレイパー。
    BaseHandlerを継承し、ファイル保存と重複管理を共通化している。
    """
    def __init__(self):
        super().__init__()
        # SSHサイト固有の設定
        self.url = "https://konanssh.synapse-blog.jp/konanssh/"
        self.save_dir = "contents/ssh"

    def run(self):
        self.log(f"🚀 Starting SSH Sync: {self.save_dir}")
        page = 1
        with ThreadPoolExecutor(max_workers=5) as executor:
            while True:
                target_url = f"{self.url}?p={page}"
                try:
                    res = self.session.get(target_url, timeout=15)
                    if res.status_code != 200:
                        break
                    
                    soup = BeautifulSoup(res.content, 'html.parser')
                    # 記事リンクの抽出
                    entries = soup.select('.entry-header a')
                    if not entries:
                        break

                    futures = []
                    for entry in entries:
                        entry_url = urljoin(self.url, entry['href'])
                        futures.append(executor.submit(self.handle_entry, entry_url))
                    
                    results = [f.result() for f in as_completed(futures)]

                    # 全てが重複なら終了
                    if not any(results):
                        self.log(f"✅ SSH Sync point reached (Page {page}).")
                        return 
                        
                    page += 1
                    time.sleep(1.0)
                except Exception as e:
                    self.log(f"  ❌ Error in SSH Scraper at page {page}: {e}")
                    break

    def handle_entry(self, url):
        """
        個別の記事ページを解析し、BaseHandlerの保存メソッドに渡す
        """
        try:
            # Blog同様、詳細ページ取得までタイトル不明のためGET先行
            # 将来的に一覧ページからタイトルを取得するように改修すれば should_fetch が活きる
            res = self.session.get(url, timeout=15)
            soup = BeautifulSoup(res.content, 'html.parser')
            
            title_tag = soup.select_one('.entry-header')
            date_tag = soup.select_one('.date-header')
            content_html = soup.select_one('.entry-content')
            
            if not title_tag or not content_html:
                return True # 解析不能なページはスキップして継続

            title = title_tag.text.strip()
            date_str = date_tag.text.strip() if date_tag else "1970年1月1日"

            # 親クラスの共通保存ロジックを呼び出す
            # 成功すればTrue、重複があればFalseが返る
            return self.save_content(self.save_dir, title, date_str, content_html)

        except Exception as e:
            self.log(f"    ❌ Failed to process SSH entry {url}: {e}")
            return True # エラーがあっても次の記事へ