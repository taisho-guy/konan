#!/usr/bin/env python3
# fmt.py - HTML / CSS / JS 専用フォーマッター
# 使用方法: python fmt.py [オプション] [対象ディレクトリ or ファイル]
#   --dry-run   : 変更内容の確認のみ（ファイルを書き換えない）
#   --indent N  : インデント幅（デフォルト: 4）
#   --ext       : 対象拡張子（デフォルト: html,css,js）
#   --check     : 未フォーマットファイルがあれば終了コード1を返す（CI用）

import os, sys, re, argparse, textwrap
from pathlib import Path

SKIP_DIRS = {'.git', 'node_modules', '__pycache__', '.cache', 'dist', 'build'}

import jsbeautifier
import cssbeautifier
from bs4 import BeautifulSoup

# ============================================================
# JS フォーマッター
# ============================================================
def format_js(src: str, indent: int) -> str:
    opts = jsbeautifier.default_options()
    opts.indent_size = indent
    opts.indent_char = ' '
    opts.max_preserve_newlines = 2
    opts.preserve_newlines = True
    opts.keep_array_indentation = False
    opts.break_chained_methods = False
    opts.indent_scripts = 'normal'
    opts.brace_style = 'collapse'
    opts.space_before_conditional = True
    opts.unescape_strings = False
    opts.jslint_happy = False
    opts.end_with_newline = True
    opts.wrap_line_length = 0
    opts.indent_inner_html = False
    opts.comma_first = False
    opts.e4x = False
    opts.indent_empty_lines = False
    return jsbeautifier.beautify(src, opts)

# ============================================================
# CSS フォーマッター
# ============================================================
def format_css(src: str, indent: int) -> str:
    opts = cssbeautifier.default_options()
    opts.indent_size = indent
    opts.indent_char = ' '
    opts.selector_separator_newline = True
    opts.end_with_newline = True
    opts.newline_between_rules = True
    opts.space_around_combinator = True
    return cssbeautifier.beautify(src, opts)

# ============================================================
# HTML フォーマッター（BeautifulSoup + カスタム整形）
# ============================================================
INLINE_TAGS = {'a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data',
               'dfn', 'em', 'i', 'kbd', 'mark', 'q', 's', 'samp', 'small',
               'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr'}
PRE_TAGS    = {'pre', 'textarea', 'script', 'style'}

def format_html(src: str, indent: int) -> str:
    from bs4 import BeautifulSoup, NavigableString, Tag, Comment
    indent_str = ' ' * indent
    soup = BeautifulSoup(src, 'html.parser')

    def _indent_tree(node, level=0):
        result = []
        pad = indent_str * level

        if isinstance(node, Comment):
            return [pad + f'<!--{node}-->']

        if isinstance(node, NavigableString):
            text = str(node)
            stripped = text.strip()
            if not stripped:
                return []
            return [pad + stripped]

        if not isinstance(node, Tag):
            return [str(node)]

        tag_name = node.name.lower() if node.name else ''

        # <pre>, <script>, <style> はそのまま維持
        if tag_name in PRE_TAGS:
            return [str(node)]

        # 自己終了タグ
        self_closing = node.is_empty_element
        attrs = ''
        for k, v in node.attrs.items():
            if isinstance(v, list):
                v = ' '.join(v)
            attrs += f' {k}="{v}"'

        open_tag  = f'<{tag_name}{attrs}>'
        close_tag = f'</{tag_name}>'

        if self_closing:
            return [f'{pad}<{tag_name}{attrs}>']

        children = list(node.children)
        child_texts = []
        for child in children:
            child_texts.extend(_indent_tree(child, level + 1))

        # インライン要素または子が全てテキストなら1行にまとめる
        is_inline = tag_name in INLINE_TAGS
        all_text  = all(isinstance(c, NavigableString) for c in children)
        inline_content = ' '.join(t.strip() for t in child_texts if t.strip())

        if is_inline or (all_text and len(inline_content) < 80):
            return [f'{pad}{open_tag}{inline_content}{close_tag}']

        if not child_texts:
            return [f'{pad}{open_tag}{close_tag}']

        lines = [f'{pad}{open_tag}']
        lines.extend(child_texts)
        lines.append(f'{pad}{close_tag}')
        return lines

    # DOCTYPE 行を保持
    doctype_line = ''
    for item in soup.contents:
        from bs4 import Doctype
        if isinstance(item, Doctype):
            doctype_line = f'<!DOCTYPE {item}>\n'
            break

    html_tag = soup.find('html')
    if html_tag:
        lines = _indent_tree(html_tag, 0)
        result = doctype_line + '\n'.join(lines) + '\n'
    else:
        # DOCTYPE なし or 断片
        lines = []
        for child in soup.contents:
            lines.extend(_indent_tree(child, 0))
        result = '\n'.join(lines) + '\n'

    return result

# ============================================================
# ファイル収集
# ============================================================
def collect_files(roots, exts):
    found = []
    for root in roots:
        p = Path(root)
        if p.is_file():
            if p.suffix.lstrip('.') in exts:
                found.append(p)
        else:
            for path in p.rglob('*'):
                if any(skip in path.parts for skip in SKIP_DIRS):
                    continue
                if path.suffix.lstrip('.') in exts:
                    found.append(path)
    return sorted(set(found))

# ============================================================
# フォーマット実行
# ============================================================
FORMATTERS = {
    'js':   format_js,
    'css':  format_css,
    'html': format_html,
}

def run(paths, indent, dry_run, check_mode, verbose):
    changed = []
    errors  = []

    for path in paths:
        ext = path.suffix.lstrip('.').lower()
        fmt = FORMATTERS.get(ext)
        if fmt is None:
            continue

        try:
            original = path.read_text(encoding='utf-8')
            formatted = fmt(original, indent)

            if original == formatted:
                if verbose:
                    print(f'  ✓ unchanged  {path}')
                continue

            changed.append(path)
            diff_lines = sum(
                1 for a, b in zip(original.splitlines(), formatted.splitlines()) if a != b
            )
            prefix = '[dry-run] ' if dry_run else ''
            print(f'  ✎ {prefix}format   {path}  ({diff_lines} lines changed)')

            if not dry_run:
                path.write_text(formatted, encoding='utf-8')

        except Exception as e:
            errors.append((path, e))
            print(f'  ✗ error      {path}  → {e}', file=sys.stderr)

    return changed, errors

# ============================================================
# エントリポイント
# ============================================================
def main():
    parser = argparse.ArgumentParser(
        description='HTML / CSS / JS フォーマッター',
        formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument('targets', nargs='*', default=['.'],
                        help='対象ファイルまたはディレクトリ（デフォルト: カレント）')
    parser.add_argument('--indent', type=int, default=4,
                        help='インデント幅（デフォルト: 4）')
    parser.add_argument('--ext', default='html,css,js',
                        help='対象拡張子（カンマ区切り、デフォルト: html,css,js）')
    parser.add_argument('--dry-run', action='store_true',
                        help='変更内容の確認のみ（ファイルを書き換えない）')
    parser.add_argument('--check', action='store_true',
                        help='未フォーマットがあれば終了コード1（CI用）')
    parser.add_argument('--verbose', '-v', action='store_true',
                        help='変更なしのファイルも表示')
    args = parser.parse_args()

    exts  = [e.strip().lstrip('.') for e in args.ext.split(',')]
    paths = collect_files(args.targets, exts)

    print(f'\n[fmt.py] 対象: {len(paths)} ファイル  indent={args.indent}  ext={exts}')
    print('-' * 60)

    changed, errors = run(paths, args.indent, args.dry_run, args.check, args.verbose)

    print('-' * 60)
    print(f'[fmt.py] 完了: {len(changed)} 件フォーマット / {len(errors)} 件エラー\n')

    if args.check and changed:
        sys.exit(1)
    if errors:
        sys.exit(2)

if __name__ == '__main__':
    main()
