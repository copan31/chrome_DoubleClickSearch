# Double Click Search

Select text on a page, then double-click the right mouse button. The extension searches that text with Chrome's default search engine and opens the results in a new tab. A single right-click still opens the context menu.

ページ上の文字を選択してから、マウスの右ボタンをダブルクリックします。選択した文字列を Chrome の既定の検索エンジンで検索し、結果を新しいタブで開きます。右クリック 1 回は、これまで通りコンテキストメニューを開きます。

This is a Manifest V3 extension for current Chrome (version 2.0.0). Chrome has disabled Manifest V2, so the previous package cannot run. The search behavior matches the Firefox add-on [firefox_DoubleClickSearch](https://github.com/copan31/firefox_DoubleClickSearch) v2.1.0: the query goes to the engine the user chose, not to a fixed Google URL.

現行の Chrome 向け Manifest V3 拡張機能です（バージョン 2.0.0）。Chrome では Manifest V2 が無効なため、以前のパッケージは動作しません。検索の動作は Firefox 版 [firefox_DoubleClickSearch](https://github.com/copan31/firefox_DoubleClickSearch) v2.1.0 に合わせ、ユーザーが選んだ検索エンジンを使います。Google の URL は固定していません。

## Use / 使い方

1. Select text in the page, or select part of a text field.
2. Double-click the right mouse button on that selection.
3. Chrome opens the results in a new tab, using the search engine from Chrome settings.

`&` and `#` are part of the query. Chrome encodes them. The 1.0.0 background script concatenated the raw text onto `https://www.google.com/search?q=`, so those characters cut the query short.

1. ページ上の文字列、または入力欄の一部を選択します。
2. 選択範囲の上でマウスの右ボタンをダブルクリックします。
3. Chrome の設定にある検索エンジンで、結果が新しいタブに開きます。

`&` や `#` も検索語の一部です。エンコードは Chrome が行います。1.0.0 は選択文字を `https://www.google.com/search?q=` の末尾にそのまま繋いでいたため、これらの文字で検索語が途中で切れていました。

## Permissions / 権限

The manifest asks for one API permission:

- `search` — `chrome.search.query`, to open a query with the default search engine. This permission has no install-time warning on its own.

The content script is registered for `*://*/*`, which is the host access the gesture needs on ordinary http(s) pages. Chrome shows the site-access warning for that script. There is no separate `host_permissions` entry, no `tabs` permission, and no remote code. `file://` pages are not matched, same as the Firefox add-on.

マニフェストの API 権限は 1 つです。

- `search` — 既定の検索エンジンで検索を開く `chrome.search.query`。この権限だけでは、インストール時の警告は出ません。

コンテンツスクリプトは `*://*/*` に登録しています。通常の http(s) ページでこの操作を行うために必要なホストアクセスで、Chrome はこのスクリプトに対してサイトアクセスの警告を出します。別の `host_permissions` は置かず、`tabs` 権限もなく、外部コードの読み込みもありません。`file://` は Firefox 版と同じく対象外です。

## Load unpacked / 開発中に読み込む

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Choose **Load unpacked** and select this directory (the folder that contains `manifest.json`).

1. `chrome://extensions` を開きます。
2. デベロッパーモードをオンにします。
3. **パッケージ化されていない拡張機能を読み込む** から、このディレクトリ（`manifest.json` があるフォルダ）を選びます。

## Chrome Web Store zip / ストア用 zip

The store rejects an archive that wraps the extension in an extra folder. `manifest.json` has to be at the root of the zip.

ストアは、拡張機能ファイルが余計なフォルダの中に入った zip を拒否します。`manifest.json` は zip の直下に置きます。

From the repository root / リポジトリのルートで:

```bash
mkdir -p dist
zip -r dist/double-click-search-2.0.0.zip \
  manifest.json \
  LICENSE \
  background-scripts \
  content-scripts \
  icons \
  -x "*.DS_Store" -x "*__MACOSX*"
```

`scripts/package-store-zip.sh` does the same thing and reads the version from `manifest.json`, writing `dist/double-click-search-<version>.zip`.

`scripts/package-store-zip.sh` も同じ zip を作ります。バージョンは `manifest.json` から読み、`dist/double-click-search-<version>.zip` に出力します。

Upload that zip in the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole). Do not upload the git checkout, the `dist/` directory itself, or a zip of the parent folder.

できた zip を [Chrome Web Store のデベロッパーダッシュボード](https://chrome.google.com/webstore/devconsole) からアップロードします。git リポジトリ全体や `dist/` フォルダ自体、親フォルダを圧縮した zip はアップロードしないでください。

`icons/icon-doubleclicksearch-128.png` is the 128×128 icon used by the store and `chrome://extensions`. It is the original 64×64 artwork scaled up. The 16, 32, and 48 pixel icons are scaled down from that same artwork.

`icons/icon-doubleclicksearch-128.png` は、ストアと `chrome://extensions` で使う 128×128 のアイコンです。元の 64×64 の画像を拡大したものです。16、32、48 ピクセルのアイコンも同じ画像から縮小しています。

## Gesture / 右クリックの判定

Version 1.0.0 listened for `mousedown` and treated the first click of any button as the start of a double-click for 350ms. The next right-click inside that window searched and called `preventDefault`. Selecting text is a left-button press, so one right-click just after a quick selection was enough to search.

1.0.0 は `mousedown` を監視し、どのボタンでも最初の 1 回をダブルクリックの開始として 350ms 覚えていました。その間の右クリックで検索し、`preventDefault` していました。文字列選択は左ボタンなので、すばやく選択した直後の右クリック 1 回でも検索が走っていました。

In current Chrome the context menu is a separate `contextmenu` event dispatched after `mousedown`. Cancelling `mousedown` does not cancel that menu by itself. The search still started, which is the bug. 2.0.0 searches only when the right button's own click count is 2 (`event.detail === 2` on a trusted `mousedown`). That follows the system double-click speed and distance, and it is a different button from the one used to select text.

現行の Chrome では、コンテキストメニューは `mousedown` の後に送られる別の `contextmenu` イベントです。`mousedown` をキャンセルしても、それだけではメニューは消えません。ただし検索自体は始まるので、これが不具合です。2.0.0 は、信頼された `mousedown` で右ボタン自身のクリック回数が 2 のとき（`event.detail === 2`）だけ検索します。間隔と移動量は OS のダブルクリック設定に従い、文字選択に使う左ボタンとは別です。

A single right-click is left alone, including one that comes right after a selection. The second press of a real right double-click cancels only that press's `contextmenu` event, so the menu does not stay up in front of the search. The Firefox add-on still arms on any first click; this port does not keep that part.

選択の直後も含め、右クリック 1 回はそのままです。本当の右ダブルクリックの 2 回目だけ、その押下の `contextmenu` をキャンセルし、メニューが検索の前に残らないようにします。Firefox 版は今も最初のクリックがどのボタンでも開始扱いです。こちらはその部分を合わせていません。

The gesture runs in the top-level page only, same as the Firefox add-on. It does not run inside iframes, on `chrome://` pages, or on other pages Chrome blocks extensions from modifying. The query is the selection as-is, including leading or trailing spaces. In a text field, the field's own selection is used when the page selection is empty.

この操作は Firefox 版と同じく、トップレベルのページだけで有効です。iframe の中、`chrome://` ページ、Chrome が拡張機能による変更を許さないページでは動きません。検索語は選択されたそのままです。前後の空白も含まれます。入力欄では、ページ側の選択が空のとき、その欄の選択範囲を使います。
