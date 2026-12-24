import type { TableName } from "./schema";

type Row = Record<string, string>;

const md = (...lines: string[]) => lines.join("\n");

const domains: Row[] = [
  {
    domain_name: "Sales",
    description: "Everything about selling: pipeline, orders and revenue.",
    business_rules: md(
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
    description: "Money in, money out: billing, margin and cash.",
    business_rules: md(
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
    description: "Who our customers are and how loyal they stay.",
    business_rules: md(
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
].map(([domain_name, category_name, description]) => ({
  domain_name: domain_name ?? "",
  category_name: category_name ?? "",
  description: description ?? "",
  business_rules: md(
    `${description} Terms in this category are maintained by the **${domain_name}** team.`,
    "",
    "## Ownership",
    "- Definitions are reviewed twice a year",
    "- Propose a change by adding a comment in the Excel file",
  ),
}));

const TERM_EXTRAS: Record<string, Row> = {
  Opportunity: {
    fr_synonyms: "affaire, opportunité",
    en_synonyms: "deal, lead",
    examples: "Renewal of Acme Corp for 40 seats; New logo: Globex trial",
  },
  "Win rate": {
    fr_synonyms: "taux de réussite, taux de gain",
    en_synonyms: "close rate, conversion rate",
    examples: "12 won / 30 closed = 40%",
  },
  "Pipeline value": {
    fr_synonyms: "valeur du pipeline, volume d'affaires",
    en_synonyms: "open pipeline, pipe",
    examples: "48 open deals totalling 1,250,000 EUR",
  },
  Order: { fr_synonyms: "commande, achat", en_synonyms: "purchase, sale", examples: "ORD-10452 placed on 2026-03-02" },
  "Average order value": {
    fr_synonyms: "panier moyen, ticket moyen",
    en_synonyms: "AOV, basket size",
    examples: "250,000 / 1,000 orders = 250",
  },
  "Net sales": {
    fr_synonyms: "chiffre d'affaires net, CA net, ventes nettes",
    en_synonyms: "turnover, net revenue",
    examples: "Gross 120,000 - discounts 8,000 - returns 2,000 = 110,000",
  },
  "Recognised revenue": {
    fr_synonyms: "revenu comptabilisé, produit reconnu",
    en_synonyms: "booked revenue, earned revenue",
    examples: "A 12-month contract of 12,000 gives 1,000 per month",
  },
  ARR: {
    fr_synonyms: "revenu récurrent annuel",
    en_synonyms: "annual recurring revenue",
    examples: "MRR 100,000 → ARR 1,200,000",
  },
  MRR: {
    fr_synonyms: "revenu récurrent mensuel",
    en_synonyms: "monthly recurring revenue",
    examples: "300 subscriptions at 50 = 15,000",
  },
  "Gross margin": {
    fr_synonyms: "marge brute",
    en_synonyms: "gross profit",
    examples: "Revenue 100 - cost of goods 62 = 38",
  },
  "Gross margin rate": {
    fr_synonyms: "taux de marge brute, marge en pourcentage",
    en_synonyms: "gross margin percentage, GM%",
    examples: "38 / 100 = 38%",
  },
  "Customer segment": {
    fr_synonyms: "segment client, segmentation",
    en_synonyms: "customer tier, cohort size band",
    examples: "SMB; Mid-market; Enterprise",
  },
  "Active customer": {
    fr_synonyms: "client actif",
    en_synonyms: "live customer, current customer",
    examples: "Last order on 2026-01-15, counted until 2027-01-14",
  },
  "Churn rate": {
    fr_synonyms: "taux d'attrition, taux de désabonnement",
    en_synonyms: "attrition, customer loss rate",
    examples: "20 lost / 1,000 at start = 2%",
  },
  "Net revenue retention": {
    fr_synonyms: "rétention nette du revenu, NRR",
    en_synonyms: "NRR, net dollar retention",
    examples: "(100 + 15 - 5 - 3) / 100 = 107%",
  },
};

/** The other terms are calculated. */
const TERM_TYPE: Row = {
  Opportunity: "Business Object",
  Order: "Business Object",
  "Active customer": "Business Object",
  "Customer segment": "Ref Data",
};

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
].map(([domain_name, category_name, term_name, description, rule]) => ({
  domain_name: domain_name ?? "",
  category_name: category_name ?? "",
  term_name: term_name ?? "",
  type: TERM_TYPE[term_name ?? ""] ?? "KPI",
  description: description ?? "",
  business_rules: md(
    `**${term_name}** is the official name used across the company. *${description}*`,
    "",
    "## Calculation rule",
    rule ?? "",
    "",
    "### Good to know",
    "- Approved by the data governance committee",
    "- Use this exact name in reports and dashboards",
    ...(term_name === "Net sales"
      ? [
          "",
          "### From gross to net",
          "![From gross to net sales](https://placehold.co/900x260/dbeafe/1e3a8a/png?text=Gross+%E2%86%92+Discounts+%E2%86%92+Returns+%E2%86%92+Net+sales)",
        ]
      : []),
  ),
  ...(TERM_EXTRAS[term_name ?? ""] ?? { fr_synonyms: "", en_synonyms: "", examples: "" }),
}));

/** Made-up Power BI addresses: `bun run demo` draws these reports without Power BI. */
const REPORT_URL = "https://app.powerbi.com/groups/me/reports";
const REPORT_IDS: Record<string, string> = {
  "Sales Performance": "00000000-0000-4000-8000-000000000001",
  "Monthly Finance Review": "00000000-0000-4000-8000-000000000002",
  "Customer Health": "00000000-0000-4000-8000-000000000003",
};
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const collections: Row[] = [
  {
    collection_name: "Commercial reports",
    description: "The reports sales and finance teams open every week.",
    business_rules: md(
      "### Growth",
      "Growth always compares the **same period** of last year, never the previous period.",
      "### Currency",
      "Amounts are in euros. Choose a region before reading amounts in local currency.",
      "### Full weeks",
      "A week runs from **Monday to Sunday**: select a Sunday to read a complete week.",
    ),
    hexa_color_code: "#A57C37",
    contacts: md(
      "## Heads of data",
      "**Alice MARTIN** – Europe",
      "",
      "**Bob CHEN** – Asia",
      "",
      "**Carla DIAZ** – Americas",
      "",
      "## Central head of data",
      "**Dana SMITH** – Head of Data",
    ),
    access: md(
      "### Request access",
      "Write to the data team with your region and your manager's name.",
      "*Answer:* within two days",
    ),
    support: md(
      "### Report an incident",
      "Fill in the incident form, with a picture of the page.",
      "### Question or suggestion",
      "Post it on the data team's channel.",
    ),
    resources: md(
      "### Data overview",
      "Refresh times, history kept, and how to build your own tables.",
      "[Open](https://example.com/data-overview)",
    ),
    faq: md(
      "### Why is today's total still low?",
      "Orders arrive every hour: today is complete the next morning.",
      "### Can I export a table?",
      "Yes, from the menu of the visual, up to 150,000 rows.",
    ),
    comparison_rules: md(
      "| Family | KPI | Comment | Week to week | Date to date |",
      "| --- | --- | --- | --- | --- |",
      "| Curve of last year | Months | On the graphs, by month | – | ✔ Month to month |",
      "| | Weeks | On the graphs, by week | ✔ Week to week | – |",
      "| | Days | On the graphs, by day | ✔ By default | To be added |",
      "| Growth of the cards | Month to date | From the first day of the month | – | ✔ |",
      "| | Week to date | From Monday, the same number of days | ✔ | – |",
      "### In short",
      "**Months** are compared date to date, **weeks** and **days** with the same weekday.",
      "### Reminder",
      "New stores are left out of every comparison.",
    ),
    versions: md(
      "| Version | Date | Comment |",
      "| --- | --- | --- |",
      "| V2 | June 2026 | One guide per report |",
      "| V1 | January 2026 | First version |",
    ),
  },
];

const reports: Row[] = [
  {
    report_name: "Sales Performance",
    short_name: "Sales",
    description: "Weekly view of pipeline, orders and win rate.",
    business_rules: md(
      "## Audience",
      "Sales leadership and regional managers.",
      "",
      "## Refresh",
      "Every Monday at 6 AM from the **CRM** and **Commerce** datasets.",
      "",
      "![Sales Performance preview](https://placehold.co/900x320/ede9fe/5b21b6/png?text=Sales+Performance+dashboard)",
      "",
      "### Tips",
      "Use the *region* filter first, it makes every page faster.",
    ),
    hexa_color_code: "#7C3AED",
    url: `${REPORT_URL}/${REPORT_IDS["Sales Performance"]}`,
    collection_name: "Commercial reports",
    filters: "Store[Region] = Europe, Asia",
    kpis: md(
      "### Sales",
      "- Net sales, orders and average order value",
      "- Available by region, store and product line",
      "### Growth %",
      "- Compares with the same period of last year",
      "- Shown by week, month and year",
      "### Win rate",
      "- Won opportunities / closed opportunities",
    ),
    filter_pane: md(
      "### Region",
      "Applies to every page. Keep **Unknown** unticked: it only holds test stores.",
      "### Number format",
      "Choose between rounded (25.6M) and detailed (25,600,000) amounts.",
    ),
  },
  {
    report_name: "Monthly Finance Review",
    collection_name: "Commercial reports",
    url: `${REPORT_URL}/${REPORT_IDS["Monthly Finance Review"]}`,
    description: "Revenue, recurring revenue and margin for the monthly close.",
    business_rules: md(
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
    description: "Segments, activity and churn of our customer base.",
    business_rules: md("## Audience", "Customer success managers.", "", "## Refresh", "Daily."),
    hexa_color_code: "#0891B2",
    url: `${REPORT_URL}/${REPORT_IDS["Customer Health"]}`,
  },
];

const pages: Row[] = [
  ["Sales Performance", "Overview", "Headline sales numbers for the week."],
  ["Sales Performance", "Pipeline", "Open opportunities and conversion."],
  ["Monthly Finance Review", "Revenue", "Recognised and recurring revenue."],
  ["Monthly Finance Review", "Margin", "Gross margin by product line."],
  ["Customer Health", "Segments", "Customer base by segment."],
  ["Customer Health", "Churn", "Lost customers and retention."],
].map(([report_name, page_name, description]) => ({
  report_name: report_name ?? "",
  page_name: page_name ?? "",
  description: description ?? "",
  url: `${REPORT_URL}/${REPORT_IDS[report_name ?? ""]}/${slug(page_name ?? "")}`,
  business_rules: md("**Use cases**", "- Prepare the weekly meeting", "- Find where a change comes from"),
}));

const sections: Row[] = [
  ["Overview", "Top filters", "Choose what the page shows."],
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
].map(([page_name, section_name, description]) => ({
  page_name: page_name ?? "",
  section_name: section_name ?? "",
  description: description ?? "",
  business_rules: md(
    "**How to read it**",
    "Hover a data point to see the exact value. Filters at the top of the page apply to this section.",
  ),
}));

/** section, visual, type, description */
const visuals: Row[] = [
  ["Top filters", "Region", "important", "Pick your region first: every page gets faster."],
  ["Top filters", "Period", "default", "The week, month or year the page is about."],
  ["Top filters", "Unit", "danger", "Amounts in local currency only make sense with **one region** selected."],
  [
    "Weekly KPIs",
    "Headline cards",
    "default",
    "Net sales, orders and average order value, with their growth vs last year.",
  ],
  [
    "Sales trend",
    "Trend chart",
    "default",
    "Net sales by week for this year and last year.\n- Hover a point for its value\n- Click a year to hide it",
  ],
  ["Sales trend", "Growth bars", "important", "The gap between the two years, week by week."],
  ["Pipeline funnel", "Funnel", "default", "Open opportunities by stage."],
  ["Win rate by rep", "Win rate table", "default", "One row per sales rep, the best first."],
  ["Revenue bridge", "Bridge", "default", "What explains the change since last month."],
  ["Recurring revenue", "Recurring trend", "default", "MRR and ARR over twelve months."],
  ["Margin by product", "Margin table", "default", "Margin and margin rate by product line."],
  ["Segment mix", "Segment chart", "default", "Active customers per segment."],
  ["Churn trend", "Churn chart", "danger", "Churn is only final ten days after the end of the month."],
  ["Retention cohort", "Cohort table", "default", "Net revenue retention by signup month."],
].map(([section_name, visual_name, type, description]) => ({
  section_name: section_name ?? "",
  visual_name: visual_name ?? "",
  type: type ?? "",
  description: description ?? "",
}));

const datasets: Row[] = [
  {
    dataset_name: "CRM",
    description: "Accounts and opportunities from the CRM.",
    business_rules: md("## Source", "Synced every hour from the CRM API.", "", "## Owner", "Sales operations."),
    hexa_color_code: "#4F46E5",
    url: "https://example.com/datasets/crm",
  },
  {
    dataset_name: "Commerce",
    description: "Orders and order lines from the e-commerce platform.",
    business_rules: md("## Source", "Nightly export from the order database."),
    hexa_color_code: "#EA580C",
    url: "https://example.com/datasets/commerce",
  },
  {
    dataset_name: "Billing",
    description: "Invoices and subscriptions from the billing system.",
    business_rules: md("## Source", "Daily snapshot of the billing system.", "", "> Amounts are stored in cents."),
    hexa_color_code: "#16A34A",
    url: "https://example.com/datasets/billing",
  },
];

const tables: Row[] = [
  ["CRM", "crm.account", "One row per customer account."],
  ["CRM", "crm.opportunity", "One row per sales opportunity."],
  ["Commerce", "commerce.order", "One row per confirmed order."],
  ["Commerce", "commerce.order_line", "One row per product in an order."],
  ["Billing", "billing.subscription", "One row per subscription."],
  ["Billing", "billing.invoice", "One row per invoice."],
].map(([dataset_name, table_name, description]) => ({
  dataset_name: dataset_name ?? "",
  table_name: table_name ?? "",
  description: description ?? "",
  business_rules: md(description ?? "", "", "Primary key is the first column of the table."),
}));

const FIELD_EXTRAS: Record<string, Row> = {
  "crm.account.account_id": {
    formula: "",
    fr_synonyms: "identifiant compte, id client",
    en_synonyms: "customer id, account key",
    examples: "ACC-00123; ACC-00124",
  },
  "crm.account.segment": {
    formula: "CASE WHEN employees < 50 THEN 'SMB' WHEN employees <= 1000 THEN 'Mid-market' ELSE 'Enterprise' END",
    fr_synonyms: "segment client, taille",
    en_synonyms: "tier, size band",
    examples: "SMB; Mid-market; Enterprise",
  },
  "crm.account.churned_at": {
    formula: "",
    fr_synonyms: "date de départ, date d'attrition",
    en_synonyms: "churn date, lost date",
    examples: "2026-02-28; null for active accounts",
  },
  "crm.opportunity.opportunity_id": {
    formula: "",
    fr_synonyms: "identifiant affaire",
    en_synonyms: "deal id",
    examples: "OPP-9001",
  },
  "crm.opportunity.stage": {
    formula: "",
    fr_synonyms: "étape, phase du pipeline",
    en_synonyms: "pipeline step, deal stage",
    examples: "Qualified; Proposal; Negotiation; Won; Lost",
  },
  "crm.opportunity.amount": {
    formula: "SUM(line_amount)",
    fr_synonyms: "montant, valeur de l'affaire",
    en_synonyms: "deal size, value",
    examples: "25000.00; 120000.00",
  },
  "crm.opportunity.owner": {
    formula: "",
    fr_synonyms: "commercial, responsable",
    en_synonyms: "sales rep, account executive",
    examples: "Alice Martin; Bob Chen",
  },
  "commerce.order.order_id": {
    formula: "",
    fr_synonyms: "numéro de commande",
    en_synonyms: "order number",
    examples: "ORD-10452",
  },
  "commerce.order.ordered_at": {
    formula: "",
    fr_synonyms: "date de commande",
    en_synonyms: "purchase date, order date",
    examples: "2026-03-02 14:31:08",
  },
  "commerce.order.net_amount": {
    formula: "gross_amount - discount_amount - returned_amount",
    fr_synonyms: "montant net, CA net",
    en_synonyms: "net sales amount, net revenue",
    examples: "110.50; 2499.00",
  },
  "commerce.order_line.product_line": {
    formula: "",
    fr_synonyms: "gamme de produits, famille",
    en_synonyms: "product family, category",
    examples: "Hardware; Software; Services",
  },
  "commerce.order_line.cost": {
    formula: "quantity * unit_cost",
    fr_synonyms: "coût des marchandises vendues, coût de revient",
    en_synonyms: "COGS, cost of sales",
    examples: "62.40; 15.00",
  },
  "billing.subscription.monthly_price": {
    formula: "yearly_price / 12",
    fr_synonyms: "prix mensuel, mensualité",
    en_synonyms: "MRR contribution, monthly fee",
    examples: "49.00; 199.00",
  },
  "billing.subscription.status": {
    formula: "",
    fr_synonyms: "statut, état de l'abonnement",
    en_synonyms: "state, lifecycle status",
    examples: "active; paused; cancelled",
  },
  "billing.invoice.recognised_amount": {
    formula: "invoice_amount * days_in_period / days_in_contract",
    fr_synonyms: "montant comptabilisé, produit reconnu",
    en_synonyms: "booked amount, earned amount",
    examples: "1000.00; 83.33",
  },
};

const fields = [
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
].map(([table_name, name = "", description, type]) => ({
  table_name: table_name ?? "",
  name,
  description: description ?? "",
  business_rules: md(
    `## ${name.split(".").pop()}`,
    `**Type:** \`${type}\``,
    "",
    `*${description}*`,
    "",
    "### Constraints",
    "- Nullable: no",
    "- PII: no",
  ),
  formula: "",
  ...FIELD_EXTRAS[name],
}));

/** What has a formula is a measure of the dataset, in a folder; the rest are the columns of the tables. */
const datasetOf = (table: string) => tables.find((row) => row.table_name === table)?.dataset_name ?? "";
const columns: Row[] = fields
  .filter((field) => !field.formula)
  .map(({ name, formula: _none, ...rest }) => ({
    dataset_name: datasetOf(rest.table_name),
    column_name: name,
    ...rest,
  }));
const measures: Row[] = fields
  .filter((field) => field.formula)
  .map(({ name, table_name, ...rest }) => ({
    dataset_name: datasetOf(table_name),
    measure_name: name,
    folder_path: /amount|price/.test(name) ? "Amounts" : "Other",
    ...rest,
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

const sectionFields = pairs("section_name", "name", [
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

/** Sample names are unique, so the full path stored in each row can be looked up from the names. */
const by = (rows: Row[], column: string) => new Map(rows.map((row) => [row[column] ?? "", row]));
const pageByName = by(pages, "page_name");
const sectionByName = by(sections, "section_name");
const termByName = by(terms, "term_name");
const columnByName = by(columns, "column_name");
const measureByName = by(measures, "measure_name");

const sectionPath = (name: string) => {
  const page = sectionByName.get(name)?.page_name ?? "";
  return [pageByName.get(page)?.report_name ?? "", page, name].join(" > ");
};
const termPath = (name: string) => {
  const term = termByName.get(name);
  return [term?.domain_name ?? "", term?.category_name ?? "", name].join(" > ");
};
/** The dictionary side of a relation: a column under its table, or a measure under its dataset. */
const dataSide = (name: string) => {
  const column = columnByName.get(name);
  const path = column ? [column.dataset_name, column.table_name, name] : [measureByName.get(name)?.dataset_name, name];
  return { to_type: column ? "column" : "measure", to_path: path.join(" > ") };
};

/** Sections use terms, columns and measures. */
const relations: Row[] = [
  ...sectionTerms.map((row) => ({
    from_type: "section",
    from_path: sectionPath(row.section_name ?? ""),
    to_type: "term",
    to_path: termPath(row.term_name ?? ""),
  })),
  ...sectionFields.map((row) => ({
    from_type: "section",
    from_path: sectionPath(row.section_name ?? ""),
    ...dataSide(row.name ?? ""),
  })),
  // The measure that carries a term.
  { from_type: "term", from_path: termPath("Net sales"), ...dataSide("commerce.order.net_amount") },
  // As read from Power BI: what each field is used for.
  ...[
    ["Overview", "Sales trend", "Trend chart", "commerce.order.ordered_at", "axis"],
    ["Overview", "Sales trend", "Growth bars", "commerce.order.net_amount", "value"],
  ].map(([page, section, visual, field = "", role]) => ({
    from_type: "visual",
    from_path: ["Sales Performance", page, section, visual].join(" > "),
    ...dataSide(field),
    role,
  })),
];

const STATUS_BY_TABLE: Partial<Record<TableName, string>> = {
  domain: "validated",
  report: "validated",
  dataset: "validated",
};
const withDefaults = (table: TableName, rows: Row[], extra: (row: Row) => Row = () => ({})) =>
  rows.map((row) => ({
    ...extra(row),
    status: STATUS_BY_TABLE[table] ?? "draft",
    reliability: "medium",
    flag: "manual",
    ...row,
  }));

export const SAMPLE_DATA: Record<TableName, Row[]> = {
  domain: withDefaults("domain", domains),
  category: withDefaults("category", categories),
  term: withDefaults("term", terms),
  collection: withDefaults("collection", collections),
  report: withDefaults("report", reports),
  page: withDefaults("page", pages),
  section: withDefaults("section", sections, (row) => ({
    report_name: pageByName.get(row.page_name ?? "")?.report_name ?? "",
  })),
  visual: withDefaults("visual", visuals, (row) => {
    const page = sectionByName.get(row.section_name ?? "")?.page_name ?? "";
    const report = pageByName.get(page)?.report_name ?? "";
    return {
      report_name: report,
      page_name: page,
      url: `${REPORT_URL}/${REPORT_IDS[report]}/${slug(page)}?pbi_source=shareVisual&visual=${slug(row.visual_name ?? "")}`,
    };
  }),
  dataset: withDefaults("dataset", datasets),
  table: withDefaults("table", tables),
  column: withDefaults("column", columns),
  measure: withDefaults("measure", measures),
  relation: withDefaults("relation", relations),
  image: [],
};
