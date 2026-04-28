from .base_handler import BaseHandler
from bs4 import BeautifulSoup
from urllib.parse import urljoin
from concurrent.futures import ThreadPoolExecutor, as_completed
import re

class ReunionScraper(BaseHandler):
    def __init__(self):
        super().__init__()
        self.index_url = "https://konan-alumni.org/news/"
        self.save_dir = "contents/reunion"

    def resolve_absolute_urls(self, html_content, base_url):
        """HTML内の相対パスをすべて絶対URLに変換する"""
        soup = BeautifulSoup(html_content, 'html.parser')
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
                    element[attr] = urljoin(base_url, val)
        return str(soup)

    def process_article(self, item):
        """個別記事の取得と保存"""
        try:
            # 更新チェック
            if not self.should_fetch(item['url'], self.save_dir, item['title']):
                return

            res = self.session.get(item['url'], timeout=15)
            if res.status_code != 200: return
            
            soup = BeautifulSoup(res.content, 'html.parser')
            # 本文エリアを特定。 .main-content はサイドバーを含むため避ける
            content_node = soup.select_one('.entry-content') or soup.select_one('.main-area')
            
            if content_node:
                # 不要なナビゲーション（前の記事・次の記事）やメタ情報を削除
                for trash in content_node.select('.post-navigation, .navigation, .entry-footer, .sharedaddy, aside'):
                    trash.decompose()

                raw_html = str(content_node)
                fixed_html = self.resolve_absolute_urls(raw_html, item['url'])
                
                # 日付形式の正規化 (2026.04.12 -> 2026-04-12)
                normalized_date = item['date'].replace('.', '-')
                
                if self.save_content(self.save_dir, item['title'], normalized_date, fixed_html):
                    self.log(f"  ✅ [Reunion] Updated: {item['title']}")
        except Exception as e:
            self.log(f"  ❌ Error processing reunion {item['title']}: {e}")

    def run(self):
        self.log(f"🚀 [Reunion] Checking: {self.index_url}")
        links = []
        try:
            res = self.session.get(self.index_url, timeout=15)
            res.raise_for_status()
            soup = BeautifulSoup(res.content, 'html.parser')

            # リストページから記事を抽出
            articles = soup.select("article.news-item")
            for a in articles:
                link_el = a.select_one(".news-title a")
                date_el = a.select_one(".news-date")
                if link_el and date_el:
                    links.append({
                        "url": urljoin(self.index_url, link_el.get('href')),
                        "title": link_el.get_text(strip=True),
                        "date": date_el.get_text(strip=True)
                    })

            with ThreadPoolExecutor(max_workers=5) as executor:
                futures = [executor.submit(self.process_article, item) for item in links]
                for _ in as_completed(futures): pass
        except Exception as e:
            self.log(f"  ❌ Critical Error in Reunion: {e}")