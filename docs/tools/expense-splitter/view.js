import { money } from "./format.js";
import { createShareClient, isShareId } from "./share.js";
import { SUPABASE_URL, SUPABASE_KEY } from "./share-config.js";

const $ = (id) => document.getElementById(id);
const REFRESH_MS = 30_000;
const client = createShareClient({ url: SUPABASE_URL, key: SUPABASE_KEY });
const shareId = new URLSearchParams(location.search).get("s");

function status(text) {
  const el = $("v-status");
  el.textContent = text;
  el.hidden = !text;
}

function li(className, ...children) {
  const el = document.createElement("li");
  if (className) el.className = className;
  el.append(...children);
  return el;
}
function span(className, text) {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = text;
  return el;
}

function strong(text) {
  const el = document.createElement("strong");
  el.textContent = text;
  return el;
}

function amountLabel(net) {
  if (net < 0) return span("v-amount neg", `Cần đóng ${money(-net)}`);
  if (net > 0) return span("v-amount pos", `Được nhận ${money(net)}`);
  return span("v-amount muted", "Đã đủ");
}

function render(data, updatedAt) {
  const name = data.name || "Buổi chia tiền";
  $("v-title").textContent = name;
  document.title = `${name} · Chia Tiền Nhóm`;
  $("v-sub").textContent = "Chỉ xem, không sửa được. Số liệu do người tạo buổi cập nhật.";
  $("v-total").textContent = `Tổng ${money(data.total ?? 0)}`;

  const people = $("v-people");
  people.replaceChildren(...(data.people ?? []).map((p) => {
    const nameEl = span("v-name", p.name || "(chưa đặt tên)");
    const detail = span("v-detail", `Đã trả ${money(p.paid)} · Phải chịu ${money(p.share)}`);
    nameEl.append(detail);
    return li("", nameEl, amountLabel(p.net));
  }));
  $("v-people-panel").hidden = false;

  const transfers = data.transfers ?? [];
  $("v-transfers").replaceChildren(...transfers.map((t) => li("", span("", `${t.from} → ${t.to}`), strong(money(t.amount)))));
  $("v-transfers-panel").hidden = transfers.length === 0;

  const when = new Date(updatedAt);
  $("v-updated").textContent = Number.isNaN(when.getTime()) ? "" : `Cập nhật lúc ${when.toLocaleString("vi-VN")}. Trang tự làm mới.`;
  status("");
}

async function load(first) {
  try {
    const row = await client.get(shareId);
    if (!row) { status("Link này không còn tồn tại (người tạo đã ngừng chia sẻ)."); return false; }
    render(row.data ?? {}, row.updated_at);
  } catch {
    if (first) status("Không tải được số liệu. Kiểm tra mạng rồi tải lại trang.");
  }
  return true;
}

(async () => {
  if (!client.configured) { status("Tính năng chia sẻ chưa được cấu hình."); return; }
  if (!isShareId(shareId)) { status("Link không hợp lệ."); return; }
  if (!(await load(true))) return;
  setInterval(() => { if (!document.hidden) load(false); }, REFRESH_MS);
})();
