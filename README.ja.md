<p align="center">
  <a href="README.md">简体中文</a> ·
  <a href="README.en.md">English</a> ·
  <strong>日本語</strong> ·
  <a href="README.zh-TW.md">繁體中文</a>
</p>

# RHINE OPTICS ARCHIVE · ライン光学映像アーカイブ

『アークナイツ』特別映像「ライン生命：アクセス」に着想を得た、**macOS** と **Windows x64（プレビュー版）** 向けの 3D 画像アーカイブ兼 Bilibili 画像アップロードクライアントです。

> **オープンソース謝辞（MIT License）**：3D 物理ベースレンダリングエンジン、すりガラス調アクリルケースモデル（`.glb`）、スタジオライティング、同期復号アニメーションは [LBEILC/RhineLabUI](https://github.com/LBEILC/RhineLabUI)（MIT）をベースに改修しています。配色とカタログ UI は [Rhine-Music-Database](https://github.com/Rhine-Music-Database/Rhine-Music-Database)（MIT）を参考にしています。詳細は [LICENSE](LICENSE) および [NOTICE.md](NOTICE.md) をご覧ください。

## 主な機能

- **Three.js リアルタイム 3D 物理レンダリング**：PBR 透過マテリアルを用いたアクリルケース、スタジオ照明、被写界深度フォグ、黒塗り解除アニメーション、**360° 分解モデルビューア**を搭載。
- **サーバーレス・完全独立型の Bilibili 画像ホスト**：
  - **Tauri v2（Rust）** により Bilibili 公式 QR コードログインに直接対応（Cookie 手動入力も可）。
  - 長期保存される `/bfs/archive/`（`member.bilibili.com/x/vu/web/cover/up`）および GIF 用 `openplatform` 経路を採用し、下書き画像の自動削除を回避。
  - 認証情報は `0600` 権限でローカル保存され、ユーザーごとのアルバムは完全に分離されます。
  - **ローカルディスクキャッシュ＋403 回避プロキシ**：アップロード画像をローカルの `cache/` にも保存するため、オフライン閲覧や高速表示が可能です。
- **快適なアルバム管理＆アップロード**：
  - ウィンドウ内への**ドラッグ＆ドロップ**、`Cmd+V` クリップボード貼り付け、`U` / `Cmd+O` ファイル選択で即座にアップロード。
  - ビジュアルカタログ（`/` または `Cmd+K`）からワンクリックで **お気に入り**・**削除**、さらに**一括管理モード**（複数選択による一括カテゴリ移動・一括お気に入り・一括削除＋ローカルキャッシュ掃除）に対応。
  - 「アカウント＆設定」（`Cmd+,`）から **5 つのアルバムカテゴリ名を自由にリネーム**可能。JSON バックアップのエクスポート／インポートにも対応。
  - 詳細画面の **2×2 コピーマトリクス**：直リンク、Markdown、`no-referrer` 付き HTML、外部プロキシ URL をワンクリックコピー。
- **光学 AI エンジン（任意・低 RPM 耐障害キュー）**：
  - **AMD Radeon Cloud (Token Factory)**、**NVIDIA NIM**、および任意の OpenAI 互換マルチモーダル API（ローカル Ollama 等）に対応。ワンクリックのモデル一覧取得で VL / Vision モデルを優先表示し、API Key は `0600` 権限でローカルにのみ保存します。
  - **低 RPM API 対策**：アップロードと AI 解析を分離したバックグラウンド RPM 制御キュー（標準 5 RPM）、`429`/`5xx` の `Retry-After` 指数バックオフ自動リトライ、**複数 API Key ローテーション**、**メイン→サブ経路の自動フェイルオーバー**（例：AMD → NVIDIA NIM やローカル Ollama）、および中断後に未処理分だけ再開できる**チェックポイント再開**を搭載。
  - 自動タイトル・タグ付け・OCR 検索・**3D トラック自動振り分け**に加え、オフライン知覚ハッシュ（`dHash`）重複排除と 3 色スペクトルフィルタを備えます。
- **macOS ネイティブ最適化**：
  - 没入感のある Overlay タイトルバー、Apple 基準のスーパー楕円アイコン、ネイティブショートカット（`Cmd+,` / `Cmd+O` / `Cmd+K` / `Cmd+W`）、バックグラウンド時の自動 GPU 省電力スロットリング。

## v0.1.14 の 3D アーカイブケース

選択中のケースには琥珀色の目印が付きます。アルバムの並び順を変えても、背ラベルの資料番号は変わりません。写真を開くと、すりガラス調のカバーが上から順に透明になります。縦長の写真もパノラマ写真も、端まで表示できます。

![ライトモードで透明カバー越しに見るサンプル写真](docs/cassette-v0.1.14.png)

## ゲームパッドとアルバム操作

標準マッピングのコントローラーでは、X / □ でアルバム一覧、Y / △ でお気に入りを開きます。ショルダーボタンでカテゴリを切り替え、トリガーでサムネイルの大きさを調整できます。一覧で X / □ を押すと色とタグで絞り込めます。詳細画面の色見本を選ぶと、16 進カラーコードをコピーできます。

![Rhine Optics Archive](docs/catalog-v0.1.13.png)

## ダウンロードとインストール

[最新版](https://github.com/Neno0212/rhine-optics-archive/releases/latest)をダウンロードし、`SHA256SUMS.txt` で照合してください。更新前にデータをバックアップして旧版を終了してください。macOS 12 以降（Apple Silicon / Intel）向けはアドホック署名済みで、Apple の公証は受けていません。Windows プレビュー版は未署名です。Windows では Cmd の代わりに Ctrl を使います。

- **macOS Universal** — `Rhine-Optics-Archive-macOS-Universal.dmg`
- **Windows x64 Preview** — `Rhine-Optics-Archive-Windows-x64-Preview.exe`

アプリのデータフォルダは macOS では `~/Library/Application Support/com.rhineoptics.archive/`、Windows では `%APPDATA%\com.rhineoptics.archive\` にあります。バックアップには認証情報が含まれる場合があるため、安全な場所に保管してください。

macOS が警告を表示する場合は、配布元とチェックサムを確認し、[Apple の案内](https://support.apple.com/ja-jp/guide/mac-help/mh40616/mac)を参照してください。

## ショートカット一覧

| ショートカット | 機能 |
| :--- | :--- |
| `←` / `→` | アルバム列を切り替え（設定から名称変更可能） |
| `↑` / `↓` | 前後の写真を選択 |
| `Enter` | ケースを引き出して詳細ビューを開く |
| `U` / `Cmd + O` | ローカル画像を選択してアップロード |
| `Cmd + V` | クリップボードの画像を直接アップロード |
| `/` / `Cmd + K` | ビジュアルカタログを開く（クイック操作・一括管理） |
| `,` / `Cmd + ,` | アカウント＆設定を開く |
| `Esc` / `Cmd + W` | モーダルを閉じる／3D 配列に戻る |

## ローカル開発

```bash
npm install
npm run dev          # Web 3D プレビュー
npm run tauri dev    # macOS デスクトップ開発（Bilibili QR・アップロード対応）
npm run tauri build  # macOS .dmg パッケージをビルド
```
