import { money } from "./format.js";
import { createShareClient, isShareId } from "./share.js";
import { SUPABASE_URL, SUPABASE_KEY } from "./share-config.js";
import { renderReadonlyGrid } from "./readonly-grid.js";

const $ = (id) => document.getElementById(id);
const REFRESH_MS = 30_000;
const client = createShareClient({ url: SUPABASE_URL, key: SUPABASE_KEY });
const shareId = new URLSearchParams(location.search).get("s");

function status(text) {
  const node = $("v-status");
  node.textContent = text;
  node.hidden = !text;
}

function node(tag, className, ...children) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  n.append(...children);
  return n;
}

// ---- link made by an older version: totals only ----
function renderLegacy(data) {
  $("v-title").textContent = data.name || "Buổi chia tiền";
  $("v-total").textContent = `Tổng ${money(data.total ?? 0)}`;
  $("v-people").replaceChildren(...(data.people ?? []).map((p) => {
    const label = p.net < 0 ? node("span", "v-amount neg", `Cần đóng ${money(-p.net)}`)
      : p.net > 0 ? node("span", "v-amount pos", `Được nhận ${money(p.net)}`) : node("span", "v-amount muted", "Đã đủ");
    return node("li", "", node("span", "v-name", p.name || "(chưa đặt tên)", node("span", "v-detail", `Đã trả ${money(p.paid)} · Phải chịu ${money(p.share)}`)), label);
  }));
  $("v-people-panel").hidden = false;
  $("v-grid-panel").hidden = true;
  $("v-settle-panel").hidden = true;
}

function render(data, updatedAt) {
  const name = data.name || "Buổi chia tiền";
  document.title = `${name} · Chia Tiền Nhóm`;
  if (Array.isArray(data.members) && Array.isArray(data.expenses)) {
    $("v-people-panel").hidden = true;
    $("v-name").value = data.name || "";
    const result = renderReadonlyGrid($("grid"), data);
    $("v-grid-panel").hidden = false;

    $("total").textContent = money(result.total);
    const nameById = new Map(result.balances.map((b) => [b.id, b.name]));
    $("transfers").replaceChildren(...result.transfers.map((t) => node("li", "", node("span", "", `${nameById.get(t.from)} → ${nameById.get(t.to)}`), node("strong", "", money(t.amount)))));
    const skipped = data.expenses.filter((e) => result.errors[e.id]);
    let hint = !data.expenses.length ? "Chưa có khoản chi." : result.transfers.length ? "" : "Không ai cần chuyển tiền.";
    if (skipped.length) hint = `${hint} Đang bỏ qua khoản lỗi: ${skipped.map((e) => e.name).join(", ")}.`.trim();
    $("settlement-hint").textContent = hint;
    $("v-settle-panel").hidden = false;
  } else {
    renderLegacy(data);
  }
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
