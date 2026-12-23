// Response time begins at delivery. Bound the wait when Messages never records it.
export function questionWindow({ afterRow, text, responseMs, deliveryMs, now = Date.now() }) {
  return { afterRow, text, responseMs, guid: null, deliveryBy: now + deliveryMs,
    deadline: afterRow === null ? now + responseMs : null };
}

export function updateQuestionWindow(window, receipt, now = Date.now()) {
  if (window.deadline !== null) return;
  if (receipt?.guid) window.guid = receipt.guid;
  if (receipt?.deliveredAt && receipt.deliveredAt <= now && receipt.deliveredAt <= window.deliveryBy) {
    window.deadline = receipt.deliveredAt + window.responseMs;
    window.outcome = 'delivered';
  } else if (now >= window.deliveryBy) {
    window.deadline = window.deliveryBy + window.responseMs;
    window.outcome = 'delivery wait expired';
  }
}

export function questionExpired(window, now = Date.now()) {
  return window.deadline !== null && now >= window.deadline;
}
