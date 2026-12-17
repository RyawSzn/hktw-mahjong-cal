"""將網頁、預設規則和香港牌字型打包成可直接開啟的離線檔。"""
from base64 import b64encode
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB = ROOT / 'web'


def build_page():
    page = (WEB / 'page.html').read_text(encoding='utf-8')
    font = b64encode((WEB / 'fonts/I.MahjongHK.otf').read_bytes()).decode('ascii')
    page = page.replace('FONT_DATA', font)
    scripts = ['rules.js', 'hand.js', 'app.js']
    page = page.replace('/* SCRIPTS */', '\n'.join((WEB / file).read_text(encoding='utf-8') for file in scripts))
    page = page.replace('FONT_LICENSE', escape((WEB / 'fonts/license/License.md').read_text(encoding='utf-8')))
    page = page.replace('RULE_DATA', escape((WEB / 'hk.mj').read_text(encoding='utf-8')))
    (ROOT / 'index.html').write_text(page, encoding='utf-8')


if __name__ == '__main__':
    build_page()
