import os, re, threading, requests, sys
from datetime import datetime
from email.utils import parsedate_to_datetime
from markdownify import markdownify as md

class BaseHandler:
    _print_lock = threading.Lock() # クラス共有のロック

    def __init__(self):
        self.lock = threading.Lock()
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        })

    def log(self, message):
        """スレッドセーフなログ出力"""
        with self._print_lock:
            print(message)
            sys.stdout.flush()

    def clean_filename(self, filename):
        return re.sub(r'[\\/*?:"<>|]', "", filename).strip().replace(" ", "_")

    def should_fetch(self, url, save_dir, title):
        """
        HEADリクエストを用いて、GETすべきかどうかを判定する。
        ローカルファイルが存在し、かつリモートのLast-Modifiedが古ければFalseを返す。
        """
        filename = f"{self.clean_filename(title)}.md"
        filepath = os.path.join(save_dir, filename)
        
        if not os.path.exists(filepath):
            return True
            
        try:
            res = self.session.head(url, timeout=5)
            remote_lm = res.headers.get('Last-Modified')
            if remote_lm:
                remote_ts = parsedate_to_datetime(remote_lm).timestamp()
                local_ts = os.path.getmtime(filepath)
                # リモートがローカルより古い、または同じならスキップ
                if remote_ts <= local_ts:
                    return False
        except Exception:
            pass  # エラー時は安全側に倒して取得する
        return True

    def save_content(self, save_dir, title, date_str, content_html, is_static=False):
        """共通の保存ロジック。日付パース、重複チェック、書き込み、utime設定を行う"""
        with self.lock: # 判定から書き込みまでをアトミックに保持
            try:
                # 日付パース
                date_part = re.sub(r'\(.\)', '', date_str).replace(' ', '').replace('年', '-').replace('月', '-').replace('日', '')
                dt = datetime.strptime(date_part, "%Y-%m-%d")
                
                os.makedirs(save_dir, exist_ok=True)
                base_name = self.clean_filename(title)
                
                # 比較用にMarkdownを生成
                markdown_text = md(str(content_html), heading_style="ATX").strip()

                filepath = os.path.join(save_dir, f"{base_name}.md")

                # 1. コンテンツの同一性検証（Content-Hash相当）
                if os.path.exists(filepath):
                    with open(filepath, 'r', encoding='utf-8') as f:
                        if f.read() == markdown_text:
                            return False # 変更なし（スキップ）

                # 2. バージョニング制御（静的ページは上書き、ブログ等は履歴保持）
                if not is_static:
                    counter = 1
                    while os.path.exists(filepath):
                        # 内容が違うが日付が同じ場合（同日修正）は上書き
                        if datetime.fromtimestamp(os.path.getmtime(filepath)).date() == dt.date():
                            break
                        filepath = os.path.join(save_dir, f"{base_name}_{counter}.md")
                        counter += 1

                with open(filepath, 'w', encoding='utf-8') as f:
                    f.write(markdown_text)
                
                # タイムスタンプ調整
                ts = dt.timestamp()
                os.utime(filepath, (ts, ts))
                return True
            except Exception as e:
                self.log(f"  ⚠️ Error saving {title}: {e}")
                return False