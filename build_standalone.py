#!/usr/bin/env python3
"""Inline all scripts into a single self-contained HTML file: scrapjack-standalone.html"""
import re, pathlib
root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text()
def inline(m):
    return '<script>\n' + (root / m.group(1)).read_text() + '\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
(root / 'scrapjack-standalone.html').write_text(html)
print('wrote scrapjack-standalone.html', len(html), 'bytes')
