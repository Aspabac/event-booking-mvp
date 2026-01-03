# イベント予約サービス MVP（デモ版）

イベント予約サービスの最速デモ実装です。

## ⚠️ デモ版の制約

- **データはメモリ保持のみ**: サーバー再起動で予約データがすべて消えます
- **管理画面なし**: イベントデータは `data/events.json` で固定管理
- **決済機能なし**: 予約は無料、ペナルティは表示・記録のみ
- **未払いロックなし**: ペナルティ発生時も予約はキャンセル状態になるだけ

## 機能

- イベント一覧表示
- イベント詳細・枠一覧・残席表示
- メールアドレス入力のみで予約（検証・メール送信なし）
- 予約一覧表示（メールアドレスで検索）
- 予約詳細表示
- キャンセル機能（期限前は無料、期限後はペナルティ発生）
- 定員管理（capacity超過予約を防止）
- 1ユーザー1イベント1枠制限

## ローカル起動

```bash
npm install
npm start
```

ブラウザで `http://localhost:3000` を開いてください。

## デプロイURL

**公開URL**: [デプロイ後に更新]

**GitHubリポジトリ**: https://github.com/Aspabac/event-booking-mvp

## 技術スタック

- Node.js + Express
- メモリ内状態管理（Map使用）
- HTMLテンプレート（サーバー側レンダリング）

## データ構造

### events.json

イベントと枠の固定データを定義します。

```json
{
  "events": [
    {
      "id": "fresh-2026-01-20",
      "title": "フレッシュ撮影会 1/20",
      "location": "都内某所",
      "description": "テストイベント",
      "ticketPriceYen": 12000,
      "cancelDeadlineHours": 24,
      "slots": [
        {
          "id": "s1",
          "startAt": "2026-01-20T10:00:00+09:00",
          "endAt": "2026-01-20T10:20:00+09:00",
          "capacity": 3
        }
      ]
    }
  ]
}
```

## API

### POST /api/reserve

予約を作成します。

**リクエスト:**
```json
{
  "eventId": "fresh-2026-01-20",
  "slotId": "s1",
  "email": "user@example.com"
}
```

**レスポンス:**
- 成功: 予約詳細ページへリダイレクト
- エラー: JSON形式でエラーメッセージ

### POST /api/cancel

予約をキャンセルします。

**リクエスト:**
```json
{
  "reservationId": "res_xxx",
  "email": "user@example.com"
}
```

**レスポンス:**
- 成功: 予約詳細ページへリダイレクト
- エラー: JSON形式でエラーメッセージ

### POST /api/my-reservations

メールアドレスで予約一覧を取得します（JSON形式）。

**リクエスト:**
```json
{
  "email": "user@example.com"
}
```

**レスポンス:**
```json
{
  "reservations": [
    {
      "id": "res_xxx",
      "eventTitle": "フレッシュ撮影会 1/20",
      "slotStart": "2026-01-20T10:00:00+09:00",
      "slotEnd": "2026-01-20T10:20:00+09:00",
      "status": "booked",
      "penaltyAmountYen": null,
      "createdAt": "2026-01-15T10:00:00.000Z",
      "canceledAt": null
    }
  ]
}
```

## 画面

- `GET /` - イベント一覧
- `GET /events/:eventId` - イベント詳細・予約フォーム
- `GET /me?email=xxx` - マイ予約（メールアドレス入力・予約一覧）
- `GET /reservation/:id` - 予約詳細
- `GET /policy` - キャンセル規定

## デプロイ手順（Railway - 推奨）

### 前提条件
- GitHubリポジトリが作成済み: https://github.com/Aspabac/event-booking-mvp

### 手順

1. [Railway](https://railway.app/) にアクセスしてログイン（GitHubアカウントでログイン可能）
2. ダッシュボードで **"New Project"** をクリック
3. **"Deploy from GitHub repo"** を選択
4. GitHubアカウントを接続（初回のみ）
5. リポジトリ `Aspabac/event-booking-mvp` を選択
6. Railwayが自動的にNode.jsを検出してデプロイを開始
7. デプロイ完了後、プロジェクトの **Settings** → **Domains** で **"Generate Domain"** をクリックしてPublic URLを取得
8. または、デプロイされたサービスの **Settings** → **Networking** でPublic URLを確認

### 環境変数

Railwayでは自動的に `PORT` 環境変数が設定されます。コード内で `process.env.PORT` を使用しているため、追加設定は不要です。

### デプロイ確認

デプロイ完了後、以下のURLで動作確認してください：
- `https://[your-app-name].railway.app/` - イベント一覧が表示されることを確認

## デプロイ手順（Render）

1. GitHubにリポジトリを作成してpush
2. [Render](https://render.com/) にログイン
3. "New" → "Web Service"
4. GitHubリポジトリを接続
5. 設定:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
6. "Create Web Service" をクリック
7. デプロイ完了後、URLを取得

## 動作確認チェックリスト

- [ ] `/` でイベント一覧が表示される
- [ ] イベント詳細で枠の残席が表示される
- [ ] 予約ができ、予約詳細ページが表示される
- [ ] `/me` でメール入力→予約一覧が表示される
- [ ] キャンセルで残席が戻る
- [ ] 期限後キャンセルでペナルティ表示が出る

## ライセンス

ISC

