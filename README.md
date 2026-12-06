# Double Click Search

Select text on a page, then double-click the right mouse button. The extension searches that text with Chrome's default search engine and opens the results in a new tab. A single right-click still opens the context menu.

ページ上の文字を選択してから、マウスの右ボタンをダブルクリックします。選択した文字列を Chrome の既定の検索エンジンで検索し、結果を新しいタブで開きます。右クリック 1 回は、これまで通りコンテキストメニューを開きます。

This is a Manifest V3 extension for current Chrome (version 2.0.2). Chrome has disabled Manifest V2, so the previous package cannot run. The search behavior matches the Firefox add-on [firefox_DoubleClickSearch](https://github.com/copan31/firefox_DoubleClickSearch): the query goes to the engine the user chose, not to a fixed Google URL.

現行の Chrome 向け Manifest V3 拡張機能です（バージョン 2.0.2）。Chrome では Manifest V2 が無効なため、以前のパッケージは動作しません。検索の動作は Firefox 版 [firefox_DoubleClickSearch](https://github.com/copan31/firefox_DoubleClickSearch) に合わせ、ユーザーが選んだ検索エンジンを使います。Google の URL は固定していません。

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

The manifest asks for two API permissions:

- `search` — `chrome.search.query`, to open a query with the default search engine. This permission has no install-time warning on its own.
- `scripting` — `chrome.scripting.executeScript`, to inject the content script into tabs that were already open. This permission has no install-time warning on its own.

`host_permissions` is `http://*/*` and `https://*/*`. Programmatic injection needs host access; the content script match does not grant it. Those are the same sites as the content script's `*://*/*` match, which already shows Chrome's site-access warning ("Read and change all your data on all websites"). The host permissions stay inside that access, so they do not add a second warning. The `tabs` permission is not used. It would add a separate "Read your browsing history" warning, and host access is enough to list open http(s) tabs. There is no remote code. `file://` pages are not matched, same as the Firefox add-on.

マニフェストの API 権限は 2 つです。

- `search` — 既定の検索エンジンで検索を開く `chrome.search.query`。この権限だけでは、インストール時の警告は出ません。
- `scripting` — すでに開いているタブへコンテンツスクリプトを入れる `chrome.scripting.executeScript`。この権限だけでも、インストール時の警告は出ません。

`host_permissions` は `http://*/*` と `https://*/*` です。スクリプトを後から入れるにはホスト権限が必要で、コンテンツスクリプトの登録だけでは足りません。範囲はコンテンツスクリプトの `*://*/*` と同じです。Chrome はもともと、そのスクリプトに対して「アクセスしたすべてのサイトのデータを読み取り、変更する」という警告を出します。ホスト権限はこの範囲の中に収まるので、警告は増えません。`tabs` 権限は使っていません。使うと「閲覧履歴を読み取る」という別の警告が増えます。開いている http(s) タブを探すだけなら、ホスト権限で足ります。外部コードの読み込みはありません。`file://` は Firefox 版と同じく対象外です。

## Load unpacked / 開発中に読み込む

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Choose **Load unpacked** and select this directory (the folder that contains `manifest.json`).

Tabs that are already open get the script on install and on update. You do not have to reload ordinary http(s) pages. `chrome://` pages and the Chrome Web Store still cannot run it.

1. `chrome://extensions` を開きます。
2. デベロッパーモードをオンにします。
3. **パッケージ化されていない拡張機能を読み込む** から、このディレクトリ（`manifest.json` があるフォルダ）を選びます。

インストール時と更新時に、すでに開いているタブへもスクリプトを入れます。普通の http(s) ページは、読み込み直さなくて大丈夫です。`chrome://` のページと Chrome ウェブストアでは、今まで通り動きません。

## Chrome Web Store zip / ストア用 zip

The store rejects an archive that wraps the extension in an extra folder. `manifest.json` has to be at the root of the zip.

ストアは、拡張機能ファイルが余計なフォルダの中に入った zip を拒否します。`manifest.json` は zip の直下に置きます。

From the repository root / リポジトリのルートで:

```bash
mkdir -p dist
zip -r dist/double-click-search-2.0.2.zip \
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

In current Chrome the context menu is a separate `contextmenu` event. Cancelling `mousedown` does not cancel that menu. Version 2.0.0 searched only when `event.detail === 2` on a trusted right-button `mousedown`. That works on Linux, where the second right-click is reported as detail 2. On Windows, Chrome opens the context menu when the first right button is released. The second press closes that menu, and Chrome sets the click count back to 1, so `detail` stays 1 and the search never starts.

現行の Chrome では、コンテキストメニューは別の `contextmenu` イベントです。`mousedown` をキャンセルしても、メニューは消えません。2.0.0 は、信頼された右ボタンの `mousedown` で `event.detail === 2` のときだけ検索していました。Linux では 2 回目が detail 2 になるので動きます。Windows では、右ボタンを 1 回離したときにメニューが開きます。2 回目はそのメニューを閉じる操作になり、Chrome がクリック回数を 1 に戻すため、`detail` は 2 にならず、検索が始まりません。

Version 2.0.1 timed right-button `mousedown` events, 350ms apart. That still did not search on Windows. A log from that machine showed the first right-click as `mousedown`, `mouseup`, `auxclick`, then `contextmenu`. The second right-click never delivered `mousedown`: the open menu swallowed it, and the page only received `mouseup` and `contextmenu`. The extension was waiting for the missing `mousedown`.

2.0.1 は右ボタンの `mousedown` の間隔を 350 ミリ秒で測っていました。Windows ではそれでも検索が始まりませんでした。その環境のログでは、1 回目は `mousedown`、`mouseup`、`auxclick`、`contextmenu` の順でした。2 回目の `mousedown` はページに届きません。開いているメニューが受け取り、ページに来るのは `mouseup` と `contextmenu` だけです。拡張機能は届かない `mousedown` を待っていました。

Version 2.0.2 pairs trusted `contextmenu` events. That event is fired for every right-click on Windows, Linux, and macOS. Two of them at most 350ms apart are a double-click. The first is never cancelled, so a single right-click still opens the menu. The second calls `preventDefault` and sends the selection once, then the pair is cleared, so a third quick right-click does not search again. A left or middle `mousedown` between the two clears the pair, so a right-click right after a drag-select does not search. Right-button `mousedown` and stray `mouseup` events are ignored. Only trusted events count. If the extension is reloaded while the page stays open, the send is ignored instead of throwing. The selection in a text field is used when the page selection is empty.

2.0.2 は、信頼された `contextmenu` を 2 つ組にして判定します。このイベントは Windows でも Linux でも macOS でも、右クリックのたびに来ます。350 ミリ秒以内の 2 回をダブルクリックとみなします。1 回目はキャンセルしないので、右クリック 1 回は今まで通りメニューを開きます。2 回目で `preventDefault` し、選択文字を 1 回だけ送り、組を消します。そのため、すぐ 3 回目を押しても検索はもう一度走りません。間に左ボタンか中ボタンの `mousedown` があると組は消えるので、ドラッグで選んだ直後の右クリックでは検索しません。右ボタンの `mousedown` と、余分な `mouseup` は見ません。信頼されたイベントだけを見ます。拡張機能を読み込み直したあとにページが開いたままでも、送信はエラーにせず無視します。入力欄では、ページ側の選択が空のとき、その欄の選択範囲を使います。

The gesture runs in the top-level page only, same as the Firefox add-on. It does not run inside iframes, on `chrome://` pages, or on other pages Chrome blocks extensions from modifying. The query is the selection as-is, including leading or trailing spaces. A second injection into the same page removes the previous listener before adding another, so one double-click does not search twice.

この操作は Firefox 版と同じく、トップレベルのページだけで有効です。iframe の中、`chrome://` ページ、Chrome が拡張機能による変更を許さないページでは動きません。検索語は選択されたそのままです。前後の空白も含まれます。同じページにスクリプトがもう一度入ったときは、先の待ち受けを外してから付け直すので、ダブルクリック 1 回で検索が 2 回走ることはありません。

## Changelog / 更新履歴

### 2.0.2

Windows では 2 回目の右クリックの `mousedown` がページに届かない。判定を `contextmenu` の間隔に変えた。右クリック 1 回はメニューのまま。3 回目ですぐには再検索しない。

On Windows the second right-click's `mousedown` never reaches the page. The gesture now pairs `contextmenu` events. A single right-click still opens the menu, and a third quick right-click does not search again.

### 2.0.1

右ボタンの `mousedown` の間隔で判定した。Windows では 2 回目の `mousedown` が届かず、検索しなかった。インストール前から開いているタブへスクリプトを入れるようにした。

Timed right-button `mousedown` events. On Windows the second `mousedown` never arrived, so the search did not run. Also injects the content script into tabs that were already open.

### 2.0.0

Manifest V3。既定の検索エンジンで検索する。`event.detail === 2` で判定したため、Windows では動かなかった。

Manifest V3. Searches with the default engine. `event.detail === 2` never became 2 on Windows, so the search did not run.
