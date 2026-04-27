from .base_handler import BaseHandler
from playwright.sync_api import sync_playwright
from urllib.parse import urljoin
from bs4 import BeautifulSoup
import os
import sys
import requests
from email.utils import parsedate_to_datetime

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
        """requestsを使用して記事詳細を取得・保存する（直列実行）"""
        try:
            # HEADリクエストで更新確認
            filename = f"{self.clean_filename(item['title'])}.md"
            filepath = os.path.join(self.save_dir, filename)
            
            if os.path.exists(filepath):
                try:
                    res = self.session.head(item['url'], timeout=5)
                    remote_lm = res.headers.get('Last-Modified')
                    if remote_lm:
                        remote_ts = parsedate_to_datetime(remote_lm).timestamp()
                        local_ts = os.path.getmtime(filepath)
                        if remote_ts <= local_ts:
                            return
                except:
                    pass

            # requests Sessionを使用
            res = self.session.get(item['url'], timeout=15)
            if res.status_code != 200: return
            
            soup = BeautifulSoup(res.content, 'html.parser')
            content_node = soup.select_one("article.contentGpArticleDoc .body")
            
            if content_node:
                # HTML文字列として取得し、リンクを補完
                raw_html = str(content_node)
                fixed_html = self.resolve_absolute_urls(raw_html, item['url'])
                self.save_content(self.save_dir, item['title'], item['date'], fixed_html)
        except Exception as e:
            self.log(f"  ❌ Error processing {item['title']}: {e}")

    def run(self):
        self.log(f"🚀 [News] Checking: {self.index_url}")
        links = []
        try:
            with sync_playwright() as p:
                browser = p.firefox.launch(headless=True)
                page = browser.new_page()
                page.goto(self.index_url, wait_until="networkidle")

                articles = page.query_selector_all(".contentGpArticleDocs .docs ul li")
                for a in articles:
                    link_el = a.query_selector("a")
                    date_el = a.query_selector(".publish_date")
                    if link_el and date_el:
                        # 記事のURL自体をまず補完
                        full_url = urljoin(self.index_url, link_el.get_attribute("href"))
                        links.append({
                            "url": full_url,
                            "title": link_el.inner_text().strip(),
                            "date": date_el.inner_text().strip()
                        })
                        
                browser.close()

            # 直列処理で安定性を確保
            for item in links:
                self.log(f"  📥 [News] Processing: {item['title']}")
                self.process_article(item)

        except Exception as e:
            self.log(f"  ❌ Critical Error: {e}")