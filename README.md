# 甲南ポータル — 鹿児島県立甲南高等学校 非公式情報集約サイト

> 各所に散乱している甲南の最新情報を1ヶ所に集約した、真のポータルサイト

**URL**: https://konan.taisho-guy.org

---

## 概要

甲南ポータルは、鹿児島県立甲南高等学校に関する情報（公式ニュース・ブログ・探究活動・同窓会など）を複数の外部サイトから自動収集し、Material Design 3 準拠の UI で一覧・検索できる **静的 PWA** です。

バックエンドサーバーは不要で、Python スクレイパーが生成した静的 JSON ファイルをフロントエンドが直接読み込みます。

---

## 技術スタック

| レイヤー | 技術 |
|---|---|
| フロントエンド | Vanilla JS (ES2020+) / HTML5 / CSS3 |
| デザインシステム | Material Design 3 (MD3) |
| Markdown レンダリング | [marked.js](https://marked.js.org/) |
| サニタイゼーション | [DOMPurify](https://github.com/cure53/DOMPurify) |
| PWA | Service Worker + Web App Manifest |
| スクレイパー | Python 3 / requests / BeautifulSoup4 |
| ホスティング | 静的ファイル配信（GitHub Pages 等） |
| フォーマッター | `fmt.py`（jsbeautifier / cssbeautifier / beautifulsoup4） |

---

## ディレクトリ構成

```
/
├── index.html               # エントリポイント
├── manifest.json            # PWA マニフェスト
├── sw.js                    # Service Worker（オフラインキャッシュ）
├── sitemap.xml
├── robots.txt
├── list.json                # [生成物] 軽量コンテンツ索引
├── search_index.json        # [生成物] 全文検索用インデックス
│
├── css/
│   ├── theme_variables.css  # CSS 変数・デスクトップレイアウト
│   ├── base_layout.css      # モバイル対応・スケルトン UI
│   └── components.css       # 各種 UI コンポーネント
│
├── js/
│   ├── memory/
│   │   └── state_layout.js  # グローバル状態・DOM キャッシュ・定数
│   ├── events/
│   │   └── command_queue.js # トップレベルイベント委譲
│   └── systems/
│       ├── theme.js         # テーマ切替（ライト / ダーク）
│       ├── data_fetcher.js  # list.json / search_index.json 取得
│       ├── navigation.js    # ドロワー開閉・ボディスクロール制御
│       ├── animation.js     # IntersectionObserver / アコーディオン
│       ├── snackbar.js      # スナックバー・リトライ制御
│       ├── ui_components.js # テーブルソート・ライトボックス・スケルトン
│       └── content_loader.js # ハッシュルーティング・Markdown 描画
│
├── contents/                # [生成物] スクレイピング済み Markdown
│   ├── news/
│   ├── blog/
│   ├── about/
│   ├── ssh/                 # 探究活動 (SSH)
│   ├── reunion/             # 同窓会
│   └── ForOthers/
│
├── scrapper/
│   ├── base_handler.py      # スクレイパー基底クラス
│   ├── blog_konan.py        # ブログ取得
│   ├── official_news.py     # 公式ニュース取得
│   ├── about_konan.py       # 学校紹介取得
│   ├── ssh_konan.py         # 探究活動取得
│   ├── reunion_konan.py     # 同窓会取得
│   └── update.py            # list.json / search_index.json 生成
│
├── scrap.py                 # スクレイパー一括実行エントリポイント
└── fmt.py                   # HTML / CSS / JS フォーマッター
```

---

## セットアップ

### 必要環境

- Python 3.10 以上
- pip

### 依存パッケージのインストール

```bash
pip install requests beautifulsoup4
```

---

## コンテンツの更新

スクレイパーを実行すると `contents/` 以下の Markdown と `list.json` / `search_index.json` が更新されます。

```bash
# 全スクレイパーを並列実行 → インデックス自動生成
python scrap.py
```

### 個別実行

```bash
python -m scrapper.blog_konan
python -m scrapper.official_news
python -m scrapper.reunion_konan
python -m scrapper.ssh_konan
python -m scrapper.about_konan

# インデックスのみ再生成
python -m scrapper.update
```

### データフロー

```
外部サイト群
  │  requests + BeautifulSoup4
  ▼
contents/{category}/*.md   ← Markdown として保存
  │  scrapper/update.py
  ▼
list.json          ← 軽量索引（ファイル名・タイトル・日付・タイムスタンプ）
search_index.json  ← 全文検索用インデックス（バックグラウンドで遅延ロード）
  │  ブラウザ fetch()
  ▼
フロントエンド（SPA）
```

---

## フロントエンドの仕組み

### ルーティング

URL ハッシュ (`#news`, `#blog`, `#reunion` 等) を `hashchange` イベントで検知し、`content_loader.js` がコンテンツを動的に差し替えます。サーバーサイド処理は不要です。

### レンダリング最適化

- **スケルトン UI**: データ取得中は shimmer アニメーション付きのプレースホルダーを表示
- **インクリメンタルレンダリング**: 一覧は `IntersectionObserver` で 20 件ずつ遅延ロード
- **アコーディオン遅延展開**: 各 Markdown は `<details>` 展開時に初めて fetch・パース

### PWA

Service Worker がコアアセットをキャッシュし、オフライン閲覧とインストールに対応しています。

---

## コードフォーマット

```bash
# カレント以下の HTML / CSS / JS を全整形
python fmt.py

# 差分確認のみ（上書きしない）
python fmt.py --dry-run

# インデント幅を変更（デフォルト: 4）
python fmt.py --indent 2

# CI 用（未整形ファイルがあれば exit code 1）
python fmt.py --check
```

---

## セクション一覧

| ハッシュ | 表示名 | データソース |
|---|---|---|
| `#home` | ホーム | 静的 HTML |
| `#news` | 新着情報 | 公式サイト |
| `#blog` | ブログ | Synapse Blog |
| `#about` | 学校紹介 | Synapse Blog |
| `#inquiry` | 探究活動 | SSH ブログ |
| `#reunion` | 同窓会 | konan-alumni.org |
| `#ForOthers` | その他 | 各種 |

---

## ライセンス

このリポジトリのコードは AGPLv3 ライセンスです。 
スクレイピング対象の各サイトのコンテンツは各サイトの利用規約に従ってください。
