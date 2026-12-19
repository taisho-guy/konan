# [鹿児島県立甲南高等学校](https://taisho-guy.github.io/konan/)（非公式）

公式ニュース・ブログ・探究活動・同窓会の情報を外部サイトから収集し、Zola + [tabi](https://github.com/welpo/tabi) で静的サイトとして公開します。

## 技術仕様

| 項目 | 内容 |
|---|---|
| 静的サイトジェネレータ | Zola 0.23.6（`indexing-ja` 付きカスタムビルド） |
| テーマ | tabi（`themes/tabi`、Git submodule） |
| 収集 | Python 3.10+ / requests / beautifulsoup4 / markdownify |
| 公開 | GitHub Pages（`.github/workflows/deploy.yml`） |

## ディレクトリ構成

```
config.toml          サイト設定
content/             Markdown（front matter: title, date）
  news/ blog/ about/ ssh/ reunion/ others/
scrapper/            収集モジュール
scrap.py             収集の一括実行
static/              静的ファイル（favicon.svg）
themes/tabi/         テーマ（submodule）
```

## セットアップ

```bash
git submodule update --init
pip install requests beautifulsoup4 markdownify
```

## コマンド

| 目的 | コマンド |
|---|---|
| コンテンツ収集 | `python scrap.py` |
| ローカル確認 | `zola serve` |
| ビルド | `zola build` |

収集結果は `content/{section}/*.md` に front matter（`title`, `date`）付きで保存されます。

## 検索

`build_search_index = true`。標準ビルドの Zola は日本語（`ja`）の検索インデックスを生成できないため、`deploy.yml` が `--features indexing-ja` 付きの Zola をビルドします（バイナリは `actions/cache` で再利用）。ローカルでの `zola build` / `zola serve` も同じビルドが必要です。
