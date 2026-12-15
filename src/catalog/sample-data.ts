import type { TableName } from "./schema";

type Row = Record<string, string>;

const md = (...lines: string[]) => lines.join("\n");

const domains: Row[] = [
  {
    domain_name: "Sales",
    summary: "Everything about selling: pipeline, orders and revenue.",
    description: md(
      "## Scope",
      "The **Sales** domain covers the full commercial cycle, from the first opportunity to the booked order.",
      "",
      "- Owned by the *Revenue Operations* team",
      "- Reviewed every quarter with Finance",
      "",
      "> Any metric shown to the board must use a definition from this glossary.",
    ),
    hexa_color_code: "#2563EB",
  },
  {
    domain_name: "Finance",
    summary: "Money in, money out: billing, margin and cash.",
    description: md(
      "## Scope",
      "The **Finance** domain defines how revenue is recognised and how profitability is measured.",
      "",
      "| Owner | Review cycle |",
      "| --- | --- |",
      "| Controlling | Monthly close |",
    ),
    hexa_color_code: "#059669",
  },
  {
    domain_name: "Customer",
    summary: "Who our customers are and how loyal they stay.",
    description: md(
      "## Scope",
      "The **Customer** domain describes accounts, segments and retention.",
      "",
      "Customer data is personal data: follow the *GDPR handbook* before exporting it.",
    ),
    hexa_color_code: "#D97706",
  },
];

const categories: Row[] = [
  ["Sales", "Pipeline", "Opportunities before they become orders."],
  ["Sales", "Orders", "Confirmed purchases and their lines."],
  ["Finance", "Revenue", "How and when revenue is counted."],
  ["Finance", "Profitability", "Margins and costs."],
  ["Customer", "Segmentation", "How customers are grouped."],
  ["Customer", "Retention", "How long customers stay."],
].map(([domain_name, category_name, summary]) => ({
  domain_name: domain_name ?? "",
  category_name: category_name ?? "",
  summary: summary ?? "",
  description: md(
    `${summary} Terms in this category are maintained by the **${domain_name}** team.`,
    "",
    "## Ownership",
    "- Definitions are reviewed twice a year",
    "- Propose a change by adding a comment in the Excel file",
  ),
}));

const terms: Row[] = [
  [
    "Sales",
    "Pipeline",
    "Opportunity",
    "A potential deal with an identified customer.",
    "Created by a sales rep once a need and a budget are confirmed.",
  ],
  [
    "Sales",
    "Pipeline",
    "Win rate",
    "Share of closed opportunities that were won.",
    "`won / (won + lost)` over the period, by count.",
  ],
  [
    "Sales",
    "Pipeline",
    "Pipeline value",
    "Total amount of open opportunities.",
    "Sum of `amount` for opportunities not yet closed, **not** weighted by probability.",
  ],
  [
    "Sales",
    "Orders",
    "Order",
    "A confirmed purchase made by a customer.",
    "An order is confirmed once payment terms are accepted.",
  ],
  [
    "Sales",
    "Orders",
    "Average order value",
    "Average amount of an order.",
    "`net sales / number of orders`. Cancelled orders are excluded.",
  ],
  [
    "Sales",
    "Orders",
    "Net sales",
    "Order amount after discounts and returns.",
    "`gross amount - discounts - returns`, excluding taxes.",
  ],
  [
    "Finance",
    "Revenue",
    "Recognised revenue",
    "Revenue booked in the period it is earned.",
    "Follows IFRS 15: revenue is recognised when the service is delivered.",
  ],
  [
    "Finance",
    "Revenue",
    "ARR",
    "Annual recurring revenue from active subscriptions.",
    "`MRR x 12`. One-off fees are excluded.",
  ],
  [
    "Finance",
    "Revenue",
    "MRR",
    "Monthly recurring revenue.",
    "Sum of the monthly price of every active subscription on the last day of the month.",
  ],
  [
    "Finance",
    "Profitability",
    "Gross margin",
    "Revenue minus cost of goods sold.",
    "Expressed in currency. See *Gross margin rate* for the percentage.",
  ],
  [
    "Finance",
    "Profitability",
    "Gross margin rate",
    "Gross margin as a share of revenue.",
    "`gross margin / recognised revenue`.",
  ],
  [
    "Customer",
    "Segmentation",
    "Customer segment",
    "Group of customers sharing a size band.",
    "SMB under 50 employees, Mid-market up to 1,000, Enterprise above.",
  ],
  [
    "Customer",
    "Segmentation",
    "Active customer",
    "Customer with at least one order in the last 12 months.",
    "Rolling 12 months, computed on the last day of the period.",
  ],
  [
    "Customer",
    "Retention",
    "Churn rate",
    "Share of customers lost over a period.",
    "`customers lost / customers at start of period`.",
  ],
  [
    "Customer",
    "Retention",
    "Net revenue retention",
    "Revenue kept from existing customers, expansion included.",
    "`(start MRR + expansion - contraction - churn) / start MRR`.",
  ],
].map(([domain_name, category_name, term_name, summary, rule]) => ({
  domain_name: domain_name ?? "",
  category_name: category_name ?? "",
  term_name: term_name ?? "",
  summary: summary ?? "",
  description: md(
    "## Definition",
    summary ?? "",
    "",
    "## Calculation rule",
    rule ?? "",
    "",
    "## Notes",
    "- Approved by the data governance committee",
    "- Use this exact name in reports and dashboards",
  ),
}));

const reports: Row[] = [
  {
    report_name: "Sales Performance",
    summary: "Weekly view of pipeline, orders and win rate.",
    description: md(
      "## Audience",
      "Sales leadership and regional managers.",
      "",
      "## Refresh",
      "Every Monday at 6 AM from the **CRM** and **Commerce** datasets.",
    ),
    hexa_color_code: "#7C3AED",
  },
  {
    report_name: "Monthly Finance Review",
    summary: "Revenue, recurring revenue and margin for the monthly close.",
    description: md(
      "## Audience",
      "CFO and controlling team.",
      "",
      "## Refresh",
      "On the third business day of each month.",
    ),
    hexa_color_code: "#DB2777",
  },
  {
    report_name: "Customer Health",
    summary: "Segments, activity and churn of our customer base.",
    description: md("## Audience", "Customer success managers.", "", "## Refresh", "Daily."),
    hexa_color_code: "#0891B2",
  },
];

const pages: Row[] = [
  ["Sales Performance", "Overview", "Headline sales numbers for the week."],
  ["Sales Performance", "Pipeline", "Open opportunities and conversion."],
  ["Monthly Finance Review", "Revenue", "Recognised and recurring revenue."],
  ["Monthly Finance Review", "Margin", "Gross margin by product line."],
  ["Customer Health", "Segments", "Customer base by segment."],
  ["Customer Health", "Churn", "Lost customers and retention."],
].map(([report_name, page_name, summary]) => ({
  report_name: report_name ?? "",
  page_name: page_name ?? "",
  summary: summary ?? "",
  description: md(`${summary} This page belongs to the **${report_name}** report.`),
}));

const sections: Row[] = [
  ["Overview", "Weekly KPIs", "Net sales, orders and average order value."],
  ["Overview", "Sales trend", "Net sales over the last 12 weeks."],
  ["Pipeline", "Pipeline funnel", "Open pipeline by stage."],
  ["Pipeline", "Win rate by rep", "Win rate for each sales rep."],
  ["Revenue", "Revenue bridge", "From last month's revenue to this month's."],
  ["Revenue", "Recurring revenue", "MRR and ARR trend."],
  ["Margin", "Margin by product", "Gross margin and margin rate per product line."],
  ["Segments", "Segment mix", "Active customers per segment."],
  ["Churn", "Churn trend", "Monthly churn rate."],
  ["Churn", "Retention cohort", "Net revenue retention by signup cohort."],
].map(([page_name, section_name, summary]) => ({
  page_name: page_name ?? "",
  section_name: section_name ?? "",
  summary: summary ?? "",
  description: md(
    summary ?? "",
    "",
    "## How to read it",
    "Hover a data point to see the exact value. Filters at the top of the page apply to this section.",
  ),
}));

const datasets: Row[] = [
  {
    dataset_name: "CRM",
    summary: "Accounts and opportunities from the CRM.",
    description: md("## Source", "Synced every hour from the CRM API.", "", "## Owner", "Sales operations."),
    hexa_color_code: "#4F46E5",
  },
  {
    dataset_name: "Commerce",
    summary: "Orders and order lines from the e-commerce platform.",
    description: md("## Source", "Nightly export from the order database."),
    hexa_color_code: "#EA580C",
  },
  {
    dataset_name: "Billing",
    summary: "Invoices and subscriptions from the billing system.",
    description: md("## Source", "Daily snapshot of the billing system.", "", "> Amounts are stored in cents."),
    hexa_color_code: "#16A34A",
  },
];

const tables: Row[] = [
  ["CRM", "crm.account", "One row per customer account."],
  ["CRM", "crm.opportunity", "One row per sales opportunity."],
  ["Commerce", "commerce.order", "One row per confirmed order."],
  ["Commerce", "commerce.order_line", "One row per product in an order."],
  ["Billing", "billing.subscription", "One row per subscription."],
  ["Billing", "billing.invoice", "One row per invoice."],
].map(([dataset_name, table_name, summary]) => ({
  dataset_name: dataset_name ?? "",
  table_name: table_name ?? "",
  summary: summary ?? "",
  description: md(summary ?? "", "", "Primary key is the first field of the table."),
}));

const fields: Row[] = [
  ["crm.account", "crm.account.account_id", "Unique account identifier.", "string"],
  ["crm.account", "crm.account.segment", "Size segment of the account.", "string"],
  ["crm.account", "crm.account.churned_at", "Date the account churned, if it did.", "date"],
  ["crm.opportunity", "crm.opportunity.opportunity_id", "Unique opportunity identifier.", "string"],
  ["crm.opportunity", "crm.opportunity.stage", "Current pipeline stage.", "string"],
  ["crm.opportunity", "crm.opportunity.amount", "Expected deal amount.", "decimal"],
  ["crm.opportunity", "crm.opportunity.owner", "Sales rep owning the deal.", "string"],
  ["commerce.order", "commerce.order.order_id", "Unique order identifier.", "string"],
  ["commerce.order", "commerce.order.ordered_at", "Date and time the order was confirmed.", "timestamp"],
  ["commerce.order", "commerce.order.net_amount", "Order amount after discounts and returns.", "decimal"],
  ["commerce.order_line", "commerce.order_line.product_line", "Product line of the item.", "string"],
  ["commerce.order_line", "commerce.order_line.cost", "Cost of goods sold for the line.", "decimal"],
  ["billing.subscription", "billing.subscription.monthly_price", "Monthly price of the subscription.", "decimal"],
  ["billing.subscription", "billing.subscription.status", "Active, paused or cancelled.", "string"],
  ["billing.invoice", "billing.invoice.recognised_amount", "Amount recognised in the period.", "decimal"],
].map(([table_name, field_name, summary, type]) => ({
  table_name: table_name ?? "",
  field_name: field_name ?? "",
  summary: summary ?? "",
  description: md(`**Type:** \`${type}\``, "", summary ?? "", "", "- Nullable: no", "- PII: no"),
}));

const pairs = (key: string, value: string, list: [string, string[]][]): Row[] =>
  list.flatMap(([section, names]) => names.map((name) => ({ [key]: section, [value]: name })));

const sectionTerms = pairs("section_name", "term_name", [
  ["Weekly KPIs", ["Net sales", "Order", "Average order value"]],
  ["Sales trend", ["Net sales"]],
  ["Pipeline funnel", ["Opportunity", "Pipeline value"]],
  ["Win rate by rep", ["Win rate", "Opportunity"]],
  ["Revenue bridge", ["Recognised revenue"]],
  ["Recurring revenue", ["MRR", "ARR"]],
  ["Margin by product", ["Gross margin", "Gross margin rate"]],
  ["Segment mix", ["Customer segment", "Active customer"]],
  ["Churn trend", ["Churn rate"]],
  ["Retention cohort", ["Net revenue retention", "MRR"]],
]);

const sectionFields = pairs("section_name", "field_name", [
  ["Weekly KPIs", ["commerce.order.order_id", "commerce.order.net_amount"]],
  ["Sales trend", ["commerce.order.ordered_at", "commerce.order.net_amount"]],
  ["Pipeline funnel", ["crm.opportunity.stage", "crm.opportunity.amount"]],
  ["Win rate by rep", ["crm.opportunity.owner", "crm.opportunity.stage"]],
  ["Revenue bridge", ["billing.invoice.recognised_amount"]],
  ["Recurring revenue", ["billing.subscription.monthly_price", "billing.subscription.status"]],
  ["Margin by product", ["commerce.order_line.product_line", "commerce.order_line.cost"]],
  ["Segment mix", ["crm.account.segment", "crm.account.account_id"]],
  ["Churn trend", ["crm.account.churned_at"]],
  ["Retention cohort", ["billing.subscription.monthly_price", "crm.account.churned_at"]],
]);

export const SAMPLE_DATA: Record<TableName, Row[]> = {
  domain: domains,
  category: categories,
  term: terms,
  report: reports,
  page: pages,
  section: sections,
  dataset: datasets,
  table: tables,
  field: fields,
  section_field: sectionFields,
  section_term: sectionTerms,
};
