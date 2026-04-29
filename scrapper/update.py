import os
import json
import re
from datetime import datetime

def get_sort_key(date_str):
    try:
        nums = re.findall(r'\d+', date_str)
        if len(nums) >= 3:
            return int(f"{nums[0]}{nums[1].zfill(2)}{nums[2].zfill(2)}")
        return 0
    except Exception:
        return 0

def run_index_builder():
    base_dir = "contents"
    output_list = "list.json"
    output_search = "search_index.json"
    categories = ["about", "news", "blog", "ssh", "reunion", "ForOthers"]

    final_list = {}
    final_search = {}

    for cat in categories:
        cat_dir = os.path.join(base_dir, cat)
        if not os.path.exists(cat_dir): continue

        final_list[cat] = []
        final_search[cat] = {}

        files = [f for f in os.listdir(cat_dir) if f.endswith(".md")]

        for filename in files:
            path = os.path.join(cat_dir, filename)
            with open(path, 'r', encoding='utf-8') as f:
                content = f.read()

            mtime = os.path.getmtime(path)
            dt = datetime.fromtimestamp(mtime)
            date_str = dt.strftime('%Y年%m月%d日')
            sort_key = int(mtime)

            title = filename.replace(".md", "")

            final_list[cat].append({
                "f": filename,
                "n": title,
                "d": date_str,
                "t": sort_key
            })

            clean_text = re.sub(r'[#*`>-]', '', content)
            clean_text = re.sub(r'\s+', ' ', clean_text).strip()
            final_search[cat][filename] = clean_text[:200]

        final_list[cat].sort(key=lambda x: x['t'], reverse=True)

    with open(output_list, 'w', encoding='utf-8') as f:
        json.dump(final_list, f, ensure_ascii=False, separators=(',', ':'))

    with open(output_search, 'w', encoding='utf-8') as f:
        json.dump(final_search, f, ensure_ascii=False, separators=(',', ':'))

    print(f"✨ Build Complete: {output_list} & {output_search}")

def update_directories_json():
    run_index_builder()

if __name__ == "__main__":
    update_directories_json()
