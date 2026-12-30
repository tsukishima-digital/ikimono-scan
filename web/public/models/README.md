# 判定モデルの配置

WebアプリはGit管理された`/models/manifest.json`を読み込み、manifestが参照するR2上のONNXモデルを端末内で実行します。

ONNXモデルはGitリポジトリへ追加しません。公開前に、モデルのライセンス、学習データの出典、再配布条件を確認してください。

各リリースの配布条件、学習データ監査、評価結果はバージョン別モデルカードへ記録します。現行版は[節足動物2,144種のv0.2.0](v0.2.0.md)、旧版は[甲虫422種のv0.1.0](v0.1.0.md)です。

ローカル成果物は`artifacts/models/`へ生成します。`LICENSE`と`SOURCE`には確認済みの内容を指定してください。未確認の成果物はR2へアップロードしないでください。

和名はiNaturalistの分類群IDをキーにした`ml/taxonomy/ja.json`からmanifestへ結合されます。モデルのクラスを更新したときは、先に分類群カタログを更新してください。

```console
ikimono-scan-ml refresh-taxonomy-ja \
  --checkpoint /path/to/best.pt \
  --output ml/taxonomy/ja.json
```

具体的な変換・アップロード手順は[`docs/model-release.md`](../../../docs/model-release.md)に記載しています。

## 配信ファイルを更新する

1. PS Softmaxは目・科・種の重みとバイアスを合算した `folded.pt` を入力にします。検証した8ビット版を再現する場合は `task model:export` に `WEIGHT_BITS=8` を渡します。省略時は32ビットです。
2. 配信する `species-vX.Y.Z.onnx` と `manifest.json` の組を確認し、公開条件、クラス順、端末での挙動を確認します。R2に置いた時点で版付きURLを知っている人は取得できます。
3. `task cf:whoami` で対象アカウントを確認し、未認証なら `task cf:login` を実行します。認証後に `task model:upload BUNDLE_DIR=artifacts/models/vX.Y.Z` を実行します。Cloudflare ViteプラグインでR2に条件付きで書き込み、`cf r2 objects get` で読み直します。新規作成できる権限に加え、WorkersプレビューとR2の読み取り権限が必要です。
4. 同じファイルを再送しても既存の重みは残ります。SHA-256が違うときは処理を止めて新しい版を発行してください。アップロード後に端末側の処理だけが中断した場合は同じタスクを再実行できます。
5. 配信対象の変更はmanifest・モデルカード・アプリをまとめたPRで確認します。転送だけでアプリは切り替わりません。デプロイ時は `task model:check-upload` がR2から重みを読み取り、Git上のmanifestと照合します。取得できない場合やハッシュが異なる場合は、インフラを変更する前に停止します。
6. 公開後は `task model:smoke` でmanifest、同じサイトの版別モデルカード、重みを照合します。旧版に戻す場合は直前のアプリとmanifestを一緒に復元し、旧URLの重みをそのまま利用します。

### GitHub ReleasesからR2へ転送する場合

同じリポジトリの `model-vX.Y.Z` に上記2ファイルがある場合、ローカルで検証した同一のディレクトリを指定して `task model:upload-release BUNDLE_DIR=artifacts/models/vX.Y.Z` を実行します。mainの手動ワークフローに版番号とmanifest自体のSHA-256を渡します。Actionsが取得できるリリースが必要です。下書きを読めない場合は公開範囲を変更せず、`task model:upload` を使ってください。

この経路ではActions上で検証したmanifestはローカルに反映されません。正常終了後、確認した `manifest.json` を `web/public/models/manifest.json` にコピーしてPRに含めてください。ワークフローはリリース作成・公開や本番デプロイを行いません。
