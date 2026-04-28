import os
import json
import re
from datetime import datetime

class IndexBuilder:
    def __init__(self):
        self.base_dir = "contents"
        self.output_list = "list.json"
        self.output_search = "search_index.json"
        # カテゴリ定義
        self.categories = ["about", "news", "blog", "ssh", "reunion", "ForOthers"]

    def get_sort_key(self, date_str):
        """日付文字列を数値のソートキー(YYYYMMDD)に変換"""
        try:
            # 「2024年04月19日」等の形式から数値を抽出
            nums = re.findall(r'\d+', date_str)
            if len(nums) >= 3:
                return int(f"{nums[0]}{nums[1].zfill(2)}{nums[2].zfill(2)}")
            return 0
        except Exception:
            return 0

    def run(self):
        final_list = {}
        final_search = {}

        for cat in self.categories:
            cat_dir = os.path.join(self.base_dir, cat)
            if not os.path.exists(cat_dir): continue

            final_list[cat] = []
            final_search[cat] = {}

            files = [f for f in os.listdir(cat_dir) if f.endswith(".md")]
            
            for filename in files:
                path = os.path.join(cat_dir, filename)
                with open(path, 'r', encoding='utf-8') as f:
                    content = f.read()

                # --- 1. メタデータの抽出 (ファイルシステムから取得) ---
                mtime = os.path.getmtime(path)
                dt = datetime.fromtimestamp(mtime)
                date_str = dt.strftime('%Y年%m月%d日')
                sort_key = int(mtime)
                
                title = filename.replace(".md", "")

                # --- 2. リスト用データの構築 (極限まで軽量化) ---
                # キー名を短縮 (f: file, n: name, d: date, t: timestamp)
                final_list[cat].append({
                    "f": filename,
                    "n": title,
                    "d": date_str,
                    "t": sort_key
                })

                # --- 3. 検索用インデックスの抽出 ---
                # 本文からタグを除去し、最初の200文字程度を抽出
                clean_text = re.sub(r'[#*`>-]', '', content) # Markdown記号除去
                clean_text = re.sub(r'\s+', ' ', clean_text).strip()
                # 辞書型に変更 { "filename.md": "content..." }
                final_search[cat][filename] = clean_text[:200]

            # --- 4. Python側で事前にソート (新着順) ---
            final_list[cat].sort(key=lambda x: x['t'], reverse=True)

        # --- 5. ファイル書き出し ---
        with open(self.output_list, 'w', encoding='utf-8') as f:
            json.dump(final_list, f, ensure_ascii=False, separators=(',', ':'))

        with open(self.output_search, 'w', encoding='utf-8') as f:
            json.dump(final_search, f, ensure_ascii=False, separators=(',', ':'))

        print(f"✨ Build Complete: {self.output_list} & {self.output_search}")

def update_directories_json():
    IndexBuilder().run()

if __name__ == "__main__":
    update_directories_json()