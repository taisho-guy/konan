from .base_handler import BaseHandler
from urllib.parse import urljoin
from bs4 import BeautifulSoup
import os
from concurrent.futures import ThreadPoolExecutor, as_completed

class OfficialScraper(BaseHandler):
    def __init__(self):
        super().__init__()
        self.index_url = "http://www.edu.pref.kagoshima.jp/sh/konan/docs/"
        self.save_dir = "contents/news"

    def resolve_absolute_urls(self, html_content, base_url):
        """HTML内の相対パスをすべて絶対URLに変換する"""
        soup = BeautifulSoup(html_content, 'html.parser')
        
        # imgタグのsrc, aタグのhrefを対象にする
        tags_attrs = {
            'img': 'src',
            'a': 'href',
            'link': 'href',
            'source': 'src'
        }
        
        for tag, attr in tags_attrs.items():
            for element in soup.find_all(tag):
                val = element.get(attr)
                if val:
                    # urljoinが /sh/... や ../... を適切に base_url と結合する
                    element[attr] = urljoin(base_url, val)
        
        return str(soup)

    def process_article(self, item):
        """requestsを使用して記事詳細を取得・保存する"""
        try:
            # 重複・更新チェック (BaseHandlerの共通メソッドを活用)
            if not self.should_fetch(item['url'], self.save_dir, item['title']):
                return

            # requests Sessionを使用
            res = self.session.get(item['url'], timeout=15)
            if res.status_code != 200: return
            
            soup = BeautifulSoup(res.content, 'html.parser')
            content_node = soup.select_one("article.contentGpArticleDoc .body")
            
            if content_node:
                # HTML文字列として取得し、リンクを補完
                raw_html = str(content_node)
                fixed_html = self.resolve_absolute_urls(raw_html, item['url'])
                if self.save_content(self.save_dir, item['title'], item['date'], fixed_html):
                    self.log(f"  ✅ [News] Updated: {item['title']}")
        except Exception as e:
            self.log(f"  ❌ Error processing {item['title']}: {e}")

    def run(self):
        self.log(f"🚀 [News] Checking: {self.index_url}")
        links = []
        try:
            res = self.session.get(self.index_url, timeout=15)
            res.raise_for_status()
            soup = BeautifulSoup(res.content, 'html.parser')

            # 記事一覧の抽出 (CMSの標準的なセレクタ、および提供されたHTMLの構造に対応)
            articles = soup.select(".contentGpArticleDocs .docs ul li")
            if not articles:
                # フォールバック: 提供されたHTML（トップページ等）の構造
                articles = soup.select("#recentDocsTab .content ul.tab1 li")

            for a in articles:
                link_el = a.find("a")
                date_el = a.select_one(".publish_date")
                if link_el and date_el:
                    full_url = urljoin(self.index_url, link_el.get('href'))
                    links.append({
                        "url": full_url,
                        "title": link_el.get_text(strip=True),
                        "date": date_el.get_text(strip=True)
                    })

            # 並列処理で高速化
            with ThreadPoolExecutor(max_workers=5) as executor:
                futures = [executor.submit(self.process_article, item) for item in links]
                for _ in as_completed(futures):
                    pass

        except Exception as e:
            self.log(f"  ❌ Critical Error: {e}")