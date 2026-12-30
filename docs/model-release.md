# Model release policy

対応種の選定、重点種の評価、スマートフォン実機での比較は[学習方針](training-policy.md)に従います。

モデル重みはソースコードのApache-2.0ライセンスの対象外です。各リリースには、モデルのバージョン、SHA-256、ライセンス、学習データの由来、対象種、評価結果を記録します。

学習画像はモデルへ同梱せず、データセットも公開しません。v0.1.0とv0.2.0は、著作物の表現を享受させない情報解析として日本の著作権法第30条の4を利用根拠にします。モデルごとの学習目的、iNaturalist利用条件との整合、写真ライセンスの監査結果、未解決項目はバージョン別のモデルカードに記録します。学習画像を復元または生成できるモデルへ、この判断を流用してはいけません。

[iNaturalist利用規約](https://www.inaturalist.org/pages/terms)は、iNaturalistのデータを使った商用目的のAI学習を禁止しています。2026年12月30日の確認時点で、学習した重みの公開や特定の配布先を求める条項は見当たりません。新しいモデルごとに最新の規約と写真ごとの利用条件を再確認します。

## 重みの公開と配信

Webアプリが読む `manifest.json` には最低限、`version`、`modelUrl`、`sha256`、`license`、`source`、`imageSize`、`classes` を含めます。ONNXはバージョン付きの不変URLでR2に置き、manifestはGitで管理します。同じURLの重みは上書きせず、修正時は新しいバージョンを発行します。

R2バケットは非公開に保ち、Cloudflare Workerを通じて推論用の重みを含むONNXを認証なしで配信します。アップロード後はURLを知っていればmanifestの切り替え前でも取得できるため、公開条件の確認は転送前に済ませます。モデル更新時は[README](../README.md)のダウンロードリンク、manifest、モデルカードを同じ版に揃えます。学習用checkpointの配布は対象外です。

当面はR2から配信します。[R2の無料枠](https://developers.cloudflare.com/r2/pricing/)はアカウント全体の保存量と操作回数で確認し、[Workersの利用量](https://developers.cloudflare.com/workers/platform/pricing/)も別途確認します。GitHub Releasesを版ごとの配布物の保管やR2への転送に使う場合も、重みはGitに追加しません。

## 変換と確認

学習済みcheckpoint、和名カタログ、新しいバージョン番号を用意します。PS Softmaxでは目・科・種の重みとバイアスを合算した `folded.pt` を使います。合算は学習側で済ませ、検証用写真で合算前後の結果を照合します。以下は8ビット版の例です。配布条件は版ごとに確認し、未確認なら公開を見送ります。

```sh
VERSION=0.2.0
BUNDLE="artifacts/models/v${VERSION}"
task model:export \
  CHECKPOINT=/path/to/folded.pt \
  VERSION="${VERSION}" \
  LICENSE=CC-BY-NC-4.0 \
  SOURCE="/models/v${VERSION}.md" \
  WEIGHT_BITS=8
```

`WEIGHT_BITS` 省略時は32ビットです。両方を比較する場合は別々の `OUTPUT_DIR` を指定します。変換後のクラス順、既存種の網羅、SHA-256、精度、ダウンロード時間、実機での判定を確認し、対応するモデルカードを作成します。評価結果をmanifestへ記入する場合は転送前に確定させます。

## R2への転送

R2に書き込むと、アプリの切り替え前でも版付きURLから取得できます。配布条件と実機の確認を終えてから、次のどちらか一方を使います。

### 認証済みの端末から直接転送する

[Cloudflare CLI `cf`](https://developers.cloudflare.com/cf/get-started/) はWebプロジェクトに固定しています。Node.js 22.19以降のLTSとTask、Pythonを使います。グローバルインストールは不要です。以前のCLIのログイン状態は引き継がれません。

```sh
npm --prefix web ci
task cf:whoami
# 未認証の場合は別の端末のブラウザでも承認できます。
task cf:login
task cf:whoami
```

対象アカウントを確認します。複数のアカウントがある場合は `CLOUDFLARE_ACCOUNT_ID` を明示します。必要な権限はR2の読み書きと、リモートバインディング用のWorkersプレビューです。学習機と転送先が別なら、検証済みのバンドルだけを転送し、受信側でもチェックサムを確認します。認証ファイルやトークンを端末間でコピーする必要はありません。

```sh
task model:upload BUNDLE_DIR="$BUNDLE"
task model:check-upload
```

`task model:upload` は実行したチェックアウトの `web/public/models/manifest.json` を更新します。別の端末でPRを作る場合は、検証した同じmanifestを使います。変換から一度に行う場合は `task model:prepare-and-upload` に変換時と同じ引数を指定できます。

### GitHub Releasesから転送する

同じリポジトリの `model-v${VERSION}` に、確認した `manifest.json` と `species-v${VERSION}.onnx` を置きます。`task model:upload-release BUNDLE_DIR="$BUNDLE"` でmainの[転送ワークフロー](../.github/workflows/upload-model.yml)を起動します。手元のmanifestのSHA-256と照合し、R2への転送後に公開URLのファイルも比較します。起動だけでは転送完了を意味しません。Actionsの成功を確認し、手元で `cp "$BUNDLE/manifest.json" web/public/models/manifest.json` を実行します。Actionsから取得できない下書きの場合、公開範囲はそのままにして直接転送の経路を使います。

### 上書き防止とリトライ

`cf` 1.4の `r2 objects put` には新規作成専用の指定がありません。両経路ともCloudflare Viteプラグインのリモートバインディングを使い、[R2の条件付き書き込み](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/#conditional-operations) で `If-None-Match: *` を適用します。書き込み用Workerはプロセス内でのみ実行し、デプロイしません。読み取りには `cf r2 objects get` を使います。

同名キーが存在しない場合だけ書き込み、R2から再取得した重みのSHA-256が一致した場合に限り、実行環境のmanifestを更新します。通信中断後は同じバンドルで再実行できます。同じ版に異なる重みを送った場合は、既存オブジェクトを残して停止します。異なるモデルには新しい版を割り当ててください。

## アプリの切り替えと復旧

1. 公開URLから取得したONNXのSHA-256を照合します。新旧の重みは別のURLで共存します。
2. manifest、版別のモデルカード、README、和名、一覧用の写真と出典、画面の対応種数を同じPRで更新し、`task release:check` を実行します。
3. PRのマージ後、`task deploy` でmainのデプロイを開始します。Actionsは先に `task model:check-upload` でR2の重みを読み取り、Git上のmanifestのSHA-256と照合します。取得できない場合や不一致の場合はインフラを変更する前に停止します。Actionsの完了を確認します。`task model:smoke` は公開中のmanifest、同じサイトにある版別モデルカード、ONNXのSHA-256を照合します。READMEに記載したリンクと配布条件も確認します。実モデルの推論とキャッシュ利用もデプロイ時にテストします。
4. 戻す場合はアプリとmanifestを含む切り替えPRの変更を新しいPRで戻し、デプロイと確認を繰り返します。R2上のファイルを削除したり上書きしたりする必要はありません。

## 学習データの監査

学習に利用したsplit manifestを入力し、ファイル名のobservation IDとURLハッシュを現在のiNaturalist photo IDへ照合します。

```console
ikimono-scan-ml-audit-provenance \
  --split-manifest /path/to/split_manifest.jsonl \
  --output /private/path/provenance.jsonl \
  --summary /private/path/summary.json
```

出力にはobservation ID、photo ID、creator、写真ページ、asset URL、photo-level license、attributionを含みます。監査JSONLはデータセットのprovenanceであり、Gitへ追加しません。summaryと各ファイルのSHA-256だけをモデルカードへ転記します。照合できない行も削除せず、`observation_not_found`または`photo_not_found`として残します。

公開中のモデルについては[`web/public/models/v0.2.0.md`](../web/public/models/v0.2.0.md)を参照してください。
