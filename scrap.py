import shutil
import os
from scrapper.blog_konan import BlogScraper
from scrapper.ssh_konan import SSHScraper
from scrapper.official_news import OfficialScraper
from scrapper.about_konan import AboutScraper
from scrapper.reunion_konan import ReunionScraper
from scrapper.update import update_directories_json
from concurrent.futures import ThreadPoolExecutor, as_completed

def cleanup():
    """__pycache__ を削除してディレクトリをクリーンに保つ"""
    cache_dir = os.path.join(os.path.dirname(__file__), 'scrapper', '__pycache__')
    if os.path.exists(cache_dir):
        try:
            shutil.rmtree(cache_dir)
            print(f"🧹 Cleaned up: {cache_dir}")
        except Exception as e:
            print(f"⚠️  Cleanup failed: {e}")

def run_pipeline():
    print("--- 🏁 Starting Konan Scrapy Pipeline ---")
    
    scrapers = [
        BlogScraper(),    # 軽量: requests
        SSHScraper(),     # 軽量: requests
        AboutScraper(),   # 軽量: requests
        OfficialScraper(), # 軽量: requests
        ReunionScraper()  # 軽量: requests
    ]
    
    # スレッドプールで並列実行しつつ、個々の完了とエラーを監視
    with ThreadPoolExecutor(max_workers=4) as executor:
        future_to_scraper = {executor.submit(s.run): s for s in scrapers}
        for future in as_completed(future_to_scraper):
            scraper = future_to_scraper[future]
            try:
                future.result()
            except Exception as e:
                print(f"  ❌ Scraper {scraper.__class__.__name__} failed: {e}")
    
    # 全てのスクレイピングが完了した後に、静的インデックスを生成（アトミック性確保）
    print("\n--- 📝 Generating Index ---")
    update_directories_json()
    
    # 全ての処理が完了した後に実行
    cleanup()
    
    print("--- 🎉 All Tasks Completed Successfully ---")

if __name__ == "__main__":
    run_pipeline()