// Read-only copy of the main screen's grid (người × khoản chi + Đã trả / Phải chịu / Còn lại), built with the same
// markup and CSS classes as app.js so the viewer looks like the app. No inputs, no popover.

import { calculate } from "./calculate.js";
import { money, shortMoney } from "./format.js";

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") node.className = value;
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((c) => c != null && c !== false));
  return node;
}

const totalOf = (expense) => Object.values(expense.cells ?? {}).reduce((s, c) => s + (c.paid || 0), 0);

function signed(net) {
  if (net > 0) return el("span", { class: "pos" }, `+${money(net)}`);
  if (net < 0) return el("span", { class: "neg" }, `−${money(-net)}`);
  return el("span", { class: "muted" }, "0");
}

function cellView(expense, member, nameOf, errorClass) {
  const cell = { on: false, paid: 0, extra: 0, treats: [], ...(expense.cells?.[member.id] ?? {}) };
  const tags = [];
  if (cell.paid) tags.push(el("span", { class: "tag paid" }, `trả ${shortMoney(cell.paid)}`));
  if (cell.extra) tags.push(el("span", { class: "tag extra" }, `riêng ${shortMoney(cell.extra)}`));
  const treated = cell.treats.map(nameOf).filter(Boolean);
  if (treated.length) tags.push(el("span", { class: "tag treat" }, `mời ${treated.join(", ")}`));
  return el("td", { class: `cell ${errorClass} ${cell.on ? "on" : "off"}` },
    el("label", { class: "check" }, el("input", { type: "checkbox", checked: cell.on, tabIndex: -1, onclick: (event) => event.preventDefault(), "aria-label": `${member.name} ${cell.on ? "có" : "không"} tham gia ${expense.name}` })),
    el("span", { class: "cell-edit" }, tags.length ? el("span", { class: "tags" }, ...tags) : null));
}

/** Fills `table` and returns calculate()'s result so the caller can show the settlement. */
export function renderReadonlyGrid(table, { members, expenses }) {
  const result = calculate(members, expenses);
  const byId = new Map(result.balances.map((b) => [b.id, b]));
  const nameOf = (id) => members.find((m) => m.id === id)?.name ?? "";
  const errorCls = (e) => (result.errors[e.id] ? "has-error" : "");

  const head = el("tr", {},
    el("th", { class: "sticky corner", scope: "col" }, "Người \\ Khoản"),
    ...expenses.map((e) => el("th", { class: `exp ${errorCls(e)}`, scope: "col" },
      el("div", { class: "exp-head" }, el("span", { class: "name-text" }, e.name)),
      el("div", { class: "exp-total" }, money(totalOf(e))),
      result.errors[e.id] && el("div", { class: "exp-error" }, result.errors[e.id]))),
    el("th", { class: "sum", scope: "col" }, "Đã trả"),
    el("th", { class: "sum", scope: "col" }, "Phải chịu"),
    el("th", { class: "sum", scope: "col" }, "Còn lại"));

  const rows = members.map((m) => {
    const b = byId.get(m.id);
    return el("tr", {},
      el("th", { class: "sticky", scope: "row" }, el("div", { class: "member-head" }, el("span", { class: "name-text" }, m.name))),
      ...expenses.map((e) => cellView(e, m, nameOf, errorCls(e))),
      el("td", { class: "sum" }, money(b.paid)),
      el("td", { class: "sum" }, money(b.share)),
      el("td", { class: "sum net" }, signed(b.net)));
  });

  const foot = el("tr", {},
    el("th", { class: "sticky", scope: "row" }, "Tổng"),
    ...expenses.map((e) => el("td", { class: `exp ${errorCls(e)}` }, result.errors[e.id] ? el("s", {}, money(totalOf(e))) : money(totalOf(e)))),
    el("td", { class: "sum" }, money(result.balances.reduce((s, b) => s + b.paid, 0))),
    el("td", { class: "sum" }, money(result.balances.reduce((s, b) => s + b.share, 0))),
    el("td", { class: "sum" }));

  table.replaceChildren(el("thead", {}, head), el("tbody", {}, ...rows), el("tfoot", {}, foot));
  return result;
}
