import { byId, element } from "./ui_helpers.js";

export function createSummaryCard(iconName, label, value) {
  const card = element("article", "summary-card");
  const iconWrap = element("span", "summary-card__icon");
  const icon = element("i", `ti ti-${iconName}`);
  icon.setAttribute("aria-hidden", "true");
  iconWrap.append(icon);
  const content = element("div");
  content.append(element("div", "summary-card__label", label));
  content.append(element("div", "summary-card__value", String(value)));
  card.append(iconWrap, content);
  return card;
}

export function renderSummary(dashboardConfig, context) {
  const cards = dashboardConfig.summaryMetrics(context);
  byId("summaryCards").replaceChildren(
    ...cards.map(([icon, label, value]) => createSummaryCard(icon, label, value))
  );
}
