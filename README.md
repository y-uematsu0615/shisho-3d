# 橋梁部材 3Dモデル集

橋梁部材（支承・伸縮装置）の3Dビューア（ブラウザで動く単体HTML）。公開URL: https://y-uematsu0615.github.io/shisho-3d/

- `index.html` 入口ページ（「全モデルをオフライン保存」ボタン付き）
- 実寸図面モデル：`BPB-400M` `BPB-400F` `RB-500F` `RB-430M`（日本支承協会 標準設計図の寸法）
- 伸縮装置：`mageba`（マゲバ マルチタイプ）、`mageba-compri`（コンプリゴムの遊間別変形、断面イメージ・推定）、`maurer-joint`（E-320）、`maurer-swivel`（ES-320）
- 構造図モデル（推定・保留中）：`S01` `S04`〜`S14` `S16`〜`S18`（支承構造・分解図の図番）
- `models.json` 公開中のモデルの一覧（入口ページはここから表示）
- `admin.html` 公開設定（モデルごとの公開・非公開の切り替え）、`locked.json` `p/` 非公開モデル（暗号化）、`lock.js` `open.html` 合言葉で開くための処理
- `sw.js` `manifest.webmanifest` オフライン保存とホーム画面追加用
- `thumbs/` 入口ページのサムネイル

推定箇所は各ページの注記を参照。
