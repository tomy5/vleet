# Vleet の開発

Node.js 26 を使います。共通コードは `app/web/packages/` に同梱しています。リポジトリ直下 から次の手順でビルドし、生成したサイトも含めてテストします。

```sh
cd app/web
npm ci --ignore-scripts
npm run build
npm test
```

`npm run typecheck` で TypeScript の型チェックだけを実行できます。ビルドは `app/web/public/` の静的ファイル、TypeScript から生成した JavaScript、フォント、`app/web/packages/branding/vleet/icon.svg` から生成したアイコンをまとめ、全配布ファイルからキャッシュの版を決めます。生成物は直接編集せず、原本を更新して再ビルドします。

画面は React 19 と TypeScript で構成しています。`src/ui/view.tsx` が起点で、起動画面、フォルダツリー、検索欄は個別のコンポーネントです。`src/ui/app.ts` が文書とタブの操作を担当し、各部品は `useSyncExternalStore` で必要な状態を購読します。本文、選択範囲、編集履歴は CodeMirror が管理します。React はビルド時に同梱され、オフラインでも利用できます。

エディターには CodeMirror、highlight.js、markdown-it を使用します。PDF は pdfmake、Word は docx を使います。書き出し時に変換処理と選択中の書体だけを読み込みます。ライブラリの更新時は `app/web/public/vendor/` のライセンス表記も確認してください。

### ローカルで確認する

リポジトリ直下 で `npm run dev` を実行し、[開発用の画面](http://127.0.0.1:47917/dev/) を開きます。再ビルド後に文書を保存して再読み込みすると、オフライン用のキャッシュを使わずに最新の表示を確認できます。PWA の更新やオフライン動作は[通常の配信先](http://127.0.0.1:47917/) で確認します。両方の画面でブラウザ保存の文書を共有します。公開時は HTTPS を使います。

ビルド後に `app/web` で次の検査を実行します。ブラウザテストには Python 3 と空きポート 48793、48794 が必要です。ブラウザは初回と Playwright 更新時にインストールしてください。

```sh
npm run lint:hooks
npm audit --audit-level=high
npx playwright install chromium firefox webkit
npm run test:e2e
npm run test:platforms
npm run bench -- --repeat-each=3
```

Chrome と Edge もインストール済みなら環境変数 `BRANDED=1` を設定して test:platforms を実行します。検証の範囲と基準は[改善記録](roadmap.md)を参照してください。

手動で個別に確認する場合は リポジトリ直下 を別のローカル HTTP サーバーで配信し、`app/web/tests/` の HTML を開きます。ローカル Git のブラウザ内テストは `git.test.html`、フォルダの展開は `tree.test.html`、検索・置換と閉じたタブの復元は `workspace.test.html`、複数画面での下書きの自動退避と復元は `drafts.test.html`、タブの切り替えと保存先は `tabs.test.html`、設定とキー操作は `shortcuts.test.html`、ブラウザ保存と OPFS の Git 履歴は `documents.test.html`、PDF・Word の書き出しは `export.test.html` で確認できます。再ビルド後はテスト用タブを閉じて開き直し、サービスワーカーの更新を反映してください。

ブランド原本を変更したら `app/web` で `npm run icons` を実行します。紹介用の `site/images/icon.svg` と配信用の画像を更新し、サイトをビルドします。操作アイコンは `app/web/packages/icons/common/` と `app/web/packages/icons/vleet/` にあります。

## 長文の動作確認

ローカル HTTP サーバーで `app/web/tests/large-document.test.html` を開くと、200万文字の日本語文書の先頭・中間・末尾を編集し、タブを切り替えた後の保存内容を全文照合します。ファイルへの書き込みはテスト用の処理で代替します。

空行で区切られた本文や見出しは、編集した範囲を解析し直します。リスト、コードブロック、参照リンクなど、周囲の構造に影響しうる変更では全文を解析するため、サイズが同じでも処理時間は異なります。

## 検証と公開

`.github/workflows/vleet.yml` でビルドとテストを実行します。現在の公開先は [Vleet](https://unhurriedhelix129.github.io/vleet/) です。main の更新時に GitHub Pages に配信します。

[改善計画と検証記録](roadmap.md)
