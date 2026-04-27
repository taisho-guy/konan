from .base_handler import BaseHandler
from bs4 import BeautifulSoup
from urllib.parse import urljoin
from datetime import datetime
import re
from concurrent.futures import ThreadPoolExecutor, as_completed

class AboutScraper(BaseHandler):
    def __init__(self):
        super().__init__()
        self.base_url = "https://edunet002.synapse-blog.jp/konan/"
        self.save_dir = "contents/about"

    def run(self):
        print(f"🚀 [About] Sequential update check starting...")
        try:
            res = self.session.get(self.base_url, timeout=15)
            soup = BeautifulSoup(res.content, 'html.parser')
            
            target_block = None
            headers = soup.find_all('h2', class_='module-header')
            for h in headers:
                if "学校基本情報" in h.text:
                    target_block = h.find_parent('div', class_='module')
                    break
            
            if not target_block:
                print("  ❌ Module 'School Basic Info' not found.")
                return

            items = target_block.select('.module-list-item a')
            
            # 並列処理に変更
            with ThreadPoolExecutor(max_workers=5) as executor:
                futures = []
                for a in items:
                    raw_title = a.text.strip()
                    clean_title = re.sub(r'^[0-9\-\.]+[ \u3000]*', '', raw_title)
                    if not clean_title: clean_title = raw_title
                    
                    full_url = urljoin(self.base_url, a.get('href'))
                    futures.append(executor.submit(self.process_page, clean_title, full_url))
                
                # 結果を監視（早期終了ロジックは並列化に伴い、全件チェックに変更）
                # Aboutは件数が少ないため、全件並列チェックの方が高速かつ確実
                for f in as_completed(futures):
                    # エラーハンドリングは内部で行われている
                    pass
            print("✅ [About] Check completed.")

        except Exception as e:
            print(f"  ❌ Critical Error in About: {e}")

    def process_page(self, title, url):
        """
        ページを処理し、新規保存・更新があった場合は True、
        重複・スキップした場合は False を返す。
        """
        try:
            res = self.session.get(url, timeout=15)
            if 'pdf' in res.headers.get('Content-Type', '').lower():
                return True # PDFは一旦スルーして次へ（継続）

            res.raise_for_status()
            soup = BeautifulSoup(res.content, 'html.parser')
            
            content_node = (
                soup.select_one('.entry-content') or 
                soup.select_one('.module-content') or
                soup.select_one('#alpha-inner')
            )
            
            if content_node:
                # 取得したHTMLをMarkdownとして保存。
                # BaseHandler.save_content は重複時に False を返すように設計されている必要がある。
                # 日付は固定（または内部で無視）して比較を行う。
                fixed_date = "2024年4月1日" 
                
                saved = self.save_content(self.save_dir, title, fixed_date, content_node)
                
                if not saved:
                    # すでに同じ内容のファイルが存在する
                    return False
                
                print(f"  ✅ [About] Updated: {title}")
                return True
            
            return True # コンテンツがない場合は一応継続
            
        except Exception as e:
            print(f"  ❌ Failed to process {title}: {e}")
            return True # エラーの場合は念のため継続