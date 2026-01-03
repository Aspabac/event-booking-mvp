const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ミドルウェア
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// イベントデータの読み込み
let eventsData = null;
try {
  const eventsPath = path.join(__dirname, 'data', 'events.json');
  const eventsFile = fs.readFileSync(eventsPath, 'utf8');
  eventsData = JSON.parse(eventsFile);
} catch (error) {
  console.error('events.jsonの読み込みに失敗しました:', error);
  process.exit(1);
}

// メモリ内状態管理
const usersByEmail = new Map(); // Map<string, { email, createdAt }>
const reservationsById = new Map(); // Map<string, Reservation>
const reservationsByEmail = new Map(); // Map<string, Set<reservationId>>
const bookedSlotCount = new Map(); // Map<string, number> key = `${eventId}:${slotId}`

// 初期化：bookedSlotCountを0で初期化
eventsData.events.forEach(event => {
  event.slots.forEach(slot => {
    const key = `${event.id}:${slot.id}`;
    if (!bookedSlotCount.has(key)) {
      bookedSlotCount.set(key, 0);
    }
  });
});

// ユーティリティ関数
function getEventById(eventId) {
  return eventsData.events.find(e => e.id === eventId);
}

function getSlotById(eventId, slotId) {
  const event = getEventById(eventId);
  if (!event) return null;
  return event.slots.find(s => s.id === slotId);
}

function generateReservationId() {
  return `res_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function formatDateTime(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
}

function getRemainingCapacity(eventId, slotId) {
  const slot = getSlotById(eventId, slotId);
  if (!slot) return 0;
  const key = `${eventId}:${slotId}`;
  const booked = bookedSlotCount.get(key) || 0;
  return Math.max(0, slot.capacity - booked);
}

// HTMLテンプレート関数
function htmlTemplate(title, body) {
  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} - イベント予約システム</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; line-height: 1.6; }
    .warning { background: #fff3cd; border: 1px solid #ffc107; padding: 10px; border-radius: 4px; margin-bottom: 20px; }
    h1 { color: #333; }
    h2 { color: #555; margin-top: 30px; }
    .event-card { border: 1px solid #ddd; padding: 15px; margin: 15px 0; border-radius: 4px; }
    .slot { border: 1px solid #eee; padding: 10px; margin: 10px 0; border-radius: 4px; }
    .slot.available { background: #f0f8f0; }
    .slot.full { background: #ffe0e0; }
    .btn { display: inline-block; padding: 10px 20px; background: #007bff; color: white; text-decoration: none; border-radius: 4px; margin: 5px 0; }
    .btn:hover { background: #0056b3; }
    .btn-danger { background: #dc3545; }
    .btn-danger:hover { background: #c82333; }
    .form-group { margin: 15px 0; }
    label { display: block; margin-bottom: 5px; font-weight: bold; }
    input[type="email"], input[type="text"] { width: 100%; max-width: 400px; padding: 8px; border: 1px solid #ddd; border-radius: 4px; }
    .reservation-item { border: 1px solid #ddd; padding: 15px; margin: 10px 0; border-radius: 4px; }
    .status-booked { color: #28a745; font-weight: bold; }
    .status-canceled_free { color: #6c757d; }
    .status-canceled_penalty { color: #dc3545; font-weight: bold; }
    .penalty { color: #dc3545; font-weight: bold; }
    nav { margin: 20px 0; }
    nav a { margin-right: 15px; color: #007bff; text-decoration: none; }
    nav a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="warning">
    ⚠️ <strong>デモ版：</strong>サーバー再起動で予約が消えます
  </div>
  <nav>
    <a href="/">イベント一覧</a>
    <a href="/me">マイ予約</a>
    <a href="/policy">キャンセル規定</a>
  </nav>
  ${body}
</body>
</html>`;
}

// ルーティング

// GET / : イベント一覧
app.get('/', (req, res) => {
  let body = '<h1>イベント一覧</h1>';
  
  eventsData.events.forEach(event => {
    body += `<div class="event-card">
      <h2>${event.title}</h2>
      <p><strong>場所:</strong> ${event.location}</p>
      <p>${event.description}</p>
      <p><strong>料金:</strong> ¥${event.ticketPriceYen.toLocaleString()}</p>
      <a href="/events/${event.id}" class="btn">詳細を見る</a>
    </div>`;
  });
  
  res.send(htmlTemplate('イベント一覧', body));
});

// GET /events/:eventId : イベント詳細
app.get('/events/:eventId', (req, res) => {
  const event = getEventById(req.params.eventId);
  if (!event) {
    return res.status(404).send(htmlTemplate('エラー', '<h1>イベントが見つかりません</h1><a href="/">イベント一覧に戻る</a>'));
  }
  
  let body = `<h1>${event.title}</h1>
    <p><strong>場所:</strong> ${event.location}</p>
    <p>${event.description}</p>
    <p><strong>料金:</strong> ¥${event.ticketPriceYen.toLocaleString()}</p>
    <p><strong>キャンセル期限:</strong> 枠開始の${event.cancelDeadlineHours}時間前まで</p>
    
    <h2>予約可能な枠</h2>`;
  
  event.slots.forEach(slot => {
    const remaining = getRemainingCapacity(event.id, slot.id);
    const isAvailable = remaining > 0;
    const slotClass = isAvailable ? 'available' : 'full';
    
    body += `<div class="slot ${slotClass}">
      <p><strong>${formatDateTime(slot.startAt)}</strong> 〜 ${formatDateTime(slot.endAt)}</p>
      <p>残席: ${remaining} / ${slot.capacity}</p>`;
    
    if (isAvailable) {
      body += `<form method="POST" action="/api/reserve" style="display: inline;">
        <input type="hidden" name="eventId" value="${event.id}">
        <input type="hidden" name="slotId" value="${slot.id}">
        <div class="form-group">
          <label for="email_${slot.id}">メールアドレス:</label>
          <input type="email" id="email_${slot.id}" name="email" required>
        </div>
        <button type="submit" class="btn">予約する</button>
      </form>`;
    } else {
      body += '<p style="color: #dc3545;">満席</p>';
    }
    
    body += '</div>';
  });
  
  res.send(htmlTemplate(event.title, body));
});

// GET /me : マイ予約
app.get('/me', (req, res) => {
  const email = req.query.email || '';
  
  let body = '<h1>マイ予約</h1>';
  body += `<form method="GET" action="/me">
    <div class="form-group">
      <label for="email">メールアドレス:</label>
      <input type="email" id="email" name="email" value="${email}" required>
      <button type="submit" class="btn">予約を確認</button>
    </div>
  </form>`;
  
  if (email) {
    const reservationIds = reservationsByEmail.get(email) || new Set();
    const reservations = Array.from(reservationIds)
      .map(id => reservationsById.get(id))
      .filter(r => r)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    
    if (reservations.length === 0) {
      body += '<p>予約が見つかりませんでした。</p>';
    } else {
      body += '<h2>予約一覧</h2>';
      reservations.forEach(reservation => {
        const event = getEventById(reservation.eventId);
        const slot = getSlotById(reservation.eventId, reservation.slotId);
        if (!event || !slot) return;
        
        let statusClass = '';
        let statusText = '';
        if (reservation.status === 'booked') {
          statusClass = 'status-booked';
          statusText = '予約済み';
        } else if (reservation.status === 'canceled_free') {
          statusClass = 'status-canceled_free';
          statusText = 'キャンセル済み（無料）';
        } else if (reservation.status === 'canceled_penalty') {
          statusClass = 'status-canceled_penalty';
          statusText = 'キャンセル済み（ペナルティ発生）';
        }
        
        body += `<div class="reservation-item">
          <h3>${event.title}</h3>
          <p><strong>枠:</strong> ${formatDateTime(slot.startAt)} 〜 ${formatDateTime(slot.endAt)}</p>
          <p><strong>状態:</strong> <span class="${statusClass}">${statusText}</span></p>`;
        
        if (reservation.penaltyAmountYen) {
          body += `<p class="penalty">ペナルティ額: ¥${reservation.penaltyAmountYen.toLocaleString()}</p>`;
        }
        
        body += `<p><strong>予約ID:</strong> ${reservation.id}</p>`;
        body += `<a href="/reservation/${reservation.id}">詳細を見る</a>`;
        
        if (reservation.status === 'booked') {
          body += ` | <form method="POST" action="/api/cancel" style="display: inline;">
            <input type="hidden" name="reservationId" value="${reservation.id}">
            <input type="hidden" name="email" value="${email}">
            <button type="submit" class="btn btn-danger" onclick="return confirm('キャンセルしますか？')">キャンセル</button>
          </form>`;
        }
        
        body += '</div>';
      });
    }
  }
  
  res.send(htmlTemplate('マイ予約', body));
});

// GET /reservation/:id : 予約詳細
app.get('/reservation/:id', (req, res) => {
  const reservation = reservationsById.get(req.params.id);
  if (!reservation) {
    return res.status(404).send(htmlTemplate('エラー', '<h1>予約が見つかりません</h1><a href="/">イベント一覧に戻る</a>'));
  }
  
  const event = getEventById(reservation.eventId);
  const slot = getSlotById(reservation.eventId, reservation.slotId);
  if (!event || !slot) {
    return res.status(404).send(htmlTemplate('エラー', '<h1>イベントまたは枠が見つかりません</h1>'));
  }
  
  let statusText = '';
  if (reservation.status === 'booked') {
    statusText = '予約済み';
  } else if (reservation.status === 'canceled_free') {
    statusText = 'キャンセル済み（無料）';
  } else if (reservation.status === 'canceled_penalty') {
    statusText = 'キャンセル済み（ペナルティ発生）';
  }
  
  let body = `<h1>予約詳細</h1>
    <div class="reservation-item">
      <p><strong>予約ID:</strong> ${reservation.id}</p>
      <p><strong>メールアドレス:</strong> ${reservation.email}</p>
      <p><strong>イベント:</strong> ${event.title}</p>
      <p><strong>枠:</strong> ${formatDateTime(slot.startAt)} 〜 ${formatDateTime(slot.endAt)}</p>
      <p><strong>状態:</strong> ${statusText}</p>
      <p><strong>予約日時:</strong> ${formatDateTime(reservation.createdAt)}</p>`;
  
  if (reservation.canceledAt) {
    body += `<p><strong>キャンセル日時:</strong> ${formatDateTime(reservation.canceledAt)}</p>`;
  }
  
  if (reservation.penaltyAmountYen) {
    body += `<p class="penalty"><strong>ペナルティ額:</strong> ¥${reservation.penaltyAmountYen.toLocaleString()}</p>`;
  }
  
  body += '</div>';
  body += `<a href="/me?email=${encodeURIComponent(reservation.email)}">マイ予約に戻る</a>`;
  
  res.send(htmlTemplate('予約詳細', body));
});

// GET /policy : キャンセル規定
app.get('/policy', (req, res) => {
  const body = `<h1>キャンセル規定</h1>
    <h2>キャンセル期限</h2>
    <p>各イベントの枠開始時刻の24時間前（またはイベントごとに設定された時間前）までにキャンセルした場合、無料でキャンセルできます。</p>
    
    <h2>期限後キャンセル</h2>
    <p>キャンセル期限を過ぎてキャンセルした場合、ペナルティとしてチケット料金（満額）が発生します。</p>
    <p><strong>注意:</strong> 本デモ版では決済機能は実装されていませんが、ペナルティ額は記録されます。</p>
    
    <h2>予約制限</h2>
    <p>1つのメールアドレスにつき、1つのイベントに1枠まで予約できます。</p>`;
  
  res.send(htmlTemplate('キャンセル規定', body));
});

// POST /api/reserve : 予約API
app.post('/api/reserve', (req, res) => {
  const { eventId, slotId, email } = req.body;
  
  // バリデーション
  if (!email || !email.trim() || !email.includes('@')) {
    return res.status(400).json({ error: '有効なメールアドレスを入力してください' });
  }
  
  const normalizedEmail = email.trim().toLowerCase();
  const event = getEventById(eventId);
  if (!event) {
    return res.status(400).json({ error: 'イベントが見つかりません' });
  }
  
  const slot = getSlotById(eventId, slotId);
  if (!slot) {
    return res.status(400).json({ error: '枠が見つかりません' });
  }
  
  // 同emailで同eventに既にbooked予約があるかチェック
  const userReservations = reservationsByEmail.get(normalizedEmail) || new Set();
  for (const resId of userReservations) {
    const existingRes = reservationsById.get(resId);
    if (existingRes && existingRes.eventId === eventId && existingRes.status === 'booked') {
      return res.status(409).json({ error: 'このイベントには既に予約があります' });
    }
  }
  
  // 残席チェック（同期処理で一気に）
  const key = `${eventId}:${slotId}`;
  const currentBooked = bookedSlotCount.get(key) || 0;
  if (currentBooked >= slot.capacity) {
    return res.status(409).json({ error: 'この枠は満席です' });
  }
  
  // 予約作成（同期処理）
  const reservationId = generateReservationId();
  const reservation = {
    id: reservationId,
    email: normalizedEmail,
    eventId,
    slotId,
    status: 'booked',
    createdAt: new Date().toISOString(),
    canceledAt: null,
    penaltyAmountYen: null
  };
  
  reservationsById.set(reservationId, reservation);
  if (!reservationsByEmail.has(normalizedEmail)) {
    reservationsByEmail.set(normalizedEmail, new Set());
  }
  reservationsByEmail.get(normalizedEmail).add(reservationId);
  
  if (!usersByEmail.has(normalizedEmail)) {
    usersByEmail.set(normalizedEmail, { email: normalizedEmail, createdAt: new Date().toISOString() });
  }
  
  // bookedSlotCountを更新（同期処理）
  bookedSlotCount.set(key, currentBooked + 1);
  
  // HTMLレスポンス（リダイレクトでも良いが、ここでは結果ページを返す）
  res.redirect(`/reservation/${reservationId}`);
});

// POST /api/cancel : キャンセルAPI
app.post('/api/cancel', (req, res) => {
  const { reservationId, email } = req.body;
  
  if (!email || !email.trim()) {
    return res.status(400).json({ error: 'メールアドレスが必要です' });
  }
  
  const normalizedEmail = email.trim().toLowerCase();
  const reservation = reservationsById.get(reservationId);
  
  if (!reservation) {
    return res.status(404).json({ error: '予約が見つかりません' });
  }
  
  if (reservation.email !== normalizedEmail) {
    return res.status(403).json({ error: 'この予約をキャンセルする権限がありません' });
  }
  
  if (reservation.status !== 'booked') {
    return res.status(409).json({ error: 'この予約は既にキャンセルされています' });
  }
  
  const event = getEventById(reservation.eventId);
  const slot = getSlotById(reservation.eventId, reservation.slotId);
  if (!event || !slot) {
    return res.status(400).json({ error: 'イベントまたは枠が見つかりません' });
  }
  
  // キャンセル期限の計算
  const slotStart = new Date(slot.startAt);
  const cancelDeadline = new Date(slotStart.getTime() - event.cancelDeadlineHours * 60 * 60 * 1000);
  const now = new Date();
  
  let newStatus;
  let penaltyAmountYen = null;
  
  if (now <= cancelDeadline) {
    newStatus = 'canceled_free';
  } else {
    newStatus = 'canceled_penalty';
    penaltyAmountYen = event.ticketPriceYen;
  }
  
  // 予約状態を更新（同期処理）
  reservation.status = newStatus;
  reservation.canceledAt = new Date().toISOString();
  reservation.penaltyAmountYen = penaltyAmountYen;
  
  // bookedSlotCountを減らす（同期処理、負にならないようガード）
  const key = `${reservation.eventId}:${reservation.slotId}`;
  const currentBooked = bookedSlotCount.get(key) || 0;
  if (currentBooked > 0) {
    bookedSlotCount.set(key, currentBooked - 1);
  }
  
  // HTMLレスポンス
  res.redirect(`/reservation/${reservationId}`);
});

// POST /api/my-reservations : 予約一覧API（JSON）
app.post('/api/my-reservations', (req, res) => {
  const { email } = req.body;
  
  if (!email || !email.trim()) {
    return res.status(400).json({ error: 'メールアドレスが必要です' });
  }
  
  const normalizedEmail = email.trim().toLowerCase();
  const reservationIds = reservationsByEmail.get(normalizedEmail) || new Set();
  const reservations = Array.from(reservationIds)
    .map(id => reservationsById.get(id))
    .filter(r => r)
    .map(reservation => {
      const event = getEventById(reservation.eventId);
      const slot = getSlotById(reservation.eventId, reservation.slotId);
      return {
        id: reservation.id,
        eventTitle: event ? event.title : '不明',
        slotStart: slot ? slot.startAt : null,
        slotEnd: slot ? slot.endAt : null,
        status: reservation.status,
        penaltyAmountYen: reservation.penaltyAmountYen,
        createdAt: reservation.createdAt,
        canceledAt: reservation.canceledAt
      };
    });
  
  res.json({ reservations });
});

// サーバー起動
app.listen(PORT, () => {
  console.log(`サーバーが起動しました: http://localhost:${PORT}`);
  console.log(`イベント数: ${eventsData.events.length}`);
});

