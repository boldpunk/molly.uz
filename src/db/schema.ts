import {
  pgTable,
  text,
  integer,
  bigint,
  date,
  doublePrecision,
  boolean,
  jsonb,
  timestamp,
  uuid,
  pgEnum,
  unique,
  index,
} from "drizzle-orm/pg-core";

export const pricingModeEnum = pgEnum("pricing_mode", [
  "per_metre",
  "fixed",
  "on_request",
]);

export const requestStatusEnum = pgEnum("request_status", [
  "new_order",
  "contacted",
  "meeting_scheduled",
  "meeting_done",
  "purchase_request",
  "deposit_received",
  "paid_full",
  "in_production",
  "ready_shipment",
]);

export const adminRoleEnum = pgEnum("admin_role", [
  "administrator",
  "content_editor",
  "catalog_manager",
  "sales_manager",
]);

export const adminUsers = pgTable("admin_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: adminRoleEnum("role").notNull().default("administrator"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  isPlaceholder: boolean("is_placeholder").notNull().default(false),
  // Cover photo for the catalog tiles and banner; the bundled photo per
  // slug is used when none has been uploaded.
  imageUrl: text("image_url"),
  sortOrder: integer("sort_order").notNull().default(0),
  filterKind: text("filter_kind", {
    enum: ["kitchen", "collection", "none"],
  })
    .notNull()
    .default("none"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export interface HardwareOption {
  id: string;
  label: string;
  pricePerMetre: number;
}

export interface ColourOption {
  id: string;
  label: string;
  swatch: string;
  imageUrl?: string;
  galleryUrls?: string[];
}

export interface ProductAttribute {
  key: string;
  value: string;
}

export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  categoryId: uuid("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "cascade" }),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  specLine: text("spec_line").notNull().default(""),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url"),
  galleryUrls: jsonb("gallery_urls").$type<string[]>().notNull().default([]),
  pricingMode: pricingModeEnum("pricing_mode").notNull().default("on_request"),
  // Base price for "fixed"-mode products (ready-made items sold at one
  // price, e.g. sofas) — pre-discount. Column kept as price_per_metre at
  // the DB level (was added but never wired up under that name) to avoid
  // an interactive drizzle-kit rename prompt; base_price is just its
  // application-facing name.
  basePrice: integer("price_per_metre"),
  discountPercent: integer("discount_percent"),
  hardwareOptions: jsonb("hardware_options").$type<HardwareOption[]>(),
  colourOptions: jsonb("colour_options").$type<ColourOption[]>(),
  collection: text("collection"),
  attributes: jsonb("attributes").$type<ProductAttribute[]>().notNull().default([]),
  isSample: boolean("is_sample").notNull().default(false),
  isFeatured: boolean("is_featured").notNull().default(false),
  // Hidden products stay in the admin but disappear from the site and bot.
  isPublished: boolean("is_published").notNull().default(true),
  metaTitle: text("meta_title"),
  metaDescription: text("meta_description"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  index("products_category_name_idx").on(table.categoryId, table.name),
  index("products_featured_idx").on(table.isFeatured),
]);

export type PageBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "image"; url: string; alt: string }
  | { type: "founder"; name: string; role: string; photoUrl: string; text: string }
  | { type: "stat_list"; items: { label: string; value: string; icon?: string }[] }
  | { type: "cta"; label: string; href: string }
  | { type: "brand_list"; items: { name: string; logoUrl: string }[] }
  | {
      type: "reviews";
      items: { name: string; role?: string; rating: number; text: string }[];
    }
  | { type: "faq"; items: { question: string; answer: string }[] }
  | {
      type: "instagram_strip";
      urls: string[];
      /** Short clips shown as live, muted, looping reels. */
      videos?: { url: string; caption?: string }[];
    }
  | {
      type: "contact_info";
      phone: string;
      email: string;
      hours: string;
      telegram: string;
      instagram: string;
      address: string;
      addressNote: string;
      mapLat: number;
      mapLng: number;
    };

export const pages = pgTable("pages", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  blocks: jsonb("blocks").$type<PageBlock[]>().notNull().default([]),
  metaTitle: text("meta_title"),
  metaDescription: text("meta_description"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// A snapshot of a page taken just before each save, so an editor can see
// what changed and put an earlier version back without a developer.
export const pageRevisions = pgTable("page_revisions", {
  id: uuid("id").primaryKey().defaultRandom(),
  pageSlug: text("page_slug").notNull(),
  title: text("title").notNull(),
  blocks: jsonb("blocks").$type<PageBlock[]>().notNull(),
  metaTitle: text("meta_title"),
  metaDescription: text("meta_description"),
  savedBy: text("saved_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [index("page_revisions_slug_created_idx").on(table.pageSlug, table.createdAt)]);

export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  telegramId: text("telegram_id").unique(),
  telegramNotifyOptIn: boolean("telegram_notify_opt_in").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Manager notes about a customer, keyed by phone digits — so a person who
// only ever left a request by phone, without an account, can have notes too.
export const customerNotes = pgTable("customer_notes", {
  phoneDigits: text("phone_digits").primaryKey(),
  notes: text("notes").notNull().default(""),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const favourites = pgTable(
  "favourites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.customerId, table.productId),
    index("favourites_customer_idx").on(table.customerId),
  ]
);

export interface StatusHistoryEntry {
  status: string;
  changedAt: string;
  employeeTelegramId?: string;
  employeeName?: string;
  amount?: number;
  note?: string;
}

// Telegram can redeliver the same update (retries after a slow/failed
// response, or after a webhook outage) — this dedupes so a redelivered
// update never re-runs handleMessage/handleCallbackQuery a second time.
export const telegramProcessedUpdates = pgTable("telegram_processed_updates", {
  updateId: text("update_id").primaryKey(),
  processedAt: timestamp("processed_at").notNull().defaultNow(),
}, (table) => [
  index("telegram_processed_updates_processed_at_idx").on(table.processedAt),
]);

export const wardrobeFinishes = pgTable("wardrobe_finishes", {
  id: uuid("id").primaryKey().defaultRandom(),
  label: text("label").notNull(),
  ral: text("ral"),
  hex: text("hex").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const employees = pgTable("employees", {
  id: uuid("id").primaryKey().defaultRandom(),
  telegramId: text("telegram_id").notNull().unique(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// A private-chat "Я менеджер" tap used to insert straight into `employees`,
// which also grants the new-order DM broadcast — meaning anyone could grant
// themselves access to every future customer's name/phone/comment. This
// queues the request instead; only an administrator moving it into
// `employees` from /admin/employees grants that access.
export const employeeApplications = pgTable("employee_applications", {
  id: uuid("id").primaryKey().defaultRandom(),
  telegramId: text("telegram_id").notNull().unique(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Brand assets an administrator can swap without a deploy. Empty or missing
// rows mean "use the built-in wordmark from the brand book", so the site is
// never left without a logo.
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const orderCounters = pgTable("order_counters", {
  year: integer("year").primaryKey(),
  seq: integer("seq").notNull().default(0),
});

// Client<->manager dialogs (§3 "Общение с менеджером" / §4 "Диалоги").
// Kept as its own thread, not folded into `requests`, so a plain question
// doesn't create a fake lead in the sales pipeline.
export const conversations = pgTable("conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerTelegramId: text("customer_telegram_id").notNull(),
  customerName: text("customer_name").notNull(),
  status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  closedAt: timestamp("closed_at"),
}, (table) => [
  index("conversations_status_updated_idx").on(table.status, table.updatedAt),
  index("conversations_customer_idx").on(table.customerTelegramId, table.status),
]);

export const conversationMessages = pgTable("conversation_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  direction: text("direction", { enum: ["from_customer", "from_staff"] }).notNull(),
  authorName: text("author_name"),
  text: text("text").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("conversation_messages_conversation_idx").on(
    table.conversationId,
    table.createdAt
  ),
]);

export const requests = pgTable("requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerId: uuid("customer_id").references(() => customers.id, {
    onDelete: "set null",
  }),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone").notNull(),
  notes: text("notes").notNull().default(""),
  source: text("source").notNull().default("Сайт"),
  status: requestStatusEnum("status").notNull().default("new_order"),
  statusHistory: jsonb("status_history")
    .$type<StatusHistoryEntry[]>()
    .notNull()
    .default([]),
  orderNumber: text("order_number").unique(),
  assignedManagerId: uuid("assigned_manager_id").references(() => employees.id, {
    onDelete: "set null",
  }),
  totalAmount: integer("total_amount"),
  depositAmount: integer("deposit_amount"),
  paidAmount: integer("paid_amount"),
  paidAt: timestamp("paid_at"),
  productionStartedAt: timestamp("production_started_at"),
  telegramMessageId: text("telegram_message_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  index("requests_created_at_idx").on(table.createdAt),
  index("requests_status_created_at_idx").on(table.status, table.createdAt),
  index("requests_customer_idx").on(table.customerId),
  index("requests_assigned_manager_idx").on(table.assignedManagerId),
]);

export const telegramPendingActions = pgTable("telegram_pending_actions", {
  key: text("key").primaryKey(),
  kind: text("kind", {
    enum: [
      "register_name",
      "amount_deposit",
      "amount_paid_full",
      "new_order_entry",
      "product_question",
      "product_question_reply",
      "conversation_reply",
    ],
  }).notNull(),
  requestId: uuid("request_id").references(() => requests.id, {
    onDelete: "cascade",
  }),
  // Opaque per-kind data that doesn't fit requestId — product_question
  // stores the product id, conversation_reply stores the conversation id.
  payload: text("payload"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("telegram_pending_actions_request_idx").on(table.requestId),
]);

export interface ProposalBrand {
  name: string;
  logoUrl?: string;
}

// Commercial proposals (КП). Money is stored in minor units (tiyin/cents) and
// quantities in thousandths, both as integers — a proposal is a priced
// document a customer is shown, so no line total may ever drift by a float
// rounding error. See src/lib/proposal-money.ts for the conversions.
export const commercialProposals = pgTable("commercial_proposals", {
  id: uuid("id").primaryKey().defaultRandom(),
  number: text("number").notNull().unique(),
  proposalDate: date("proposal_date").notNull(),
  // Linked account when the client has one; the snapshot fields below are
  // still always filled, so editing a customer later never rewrites a
  // proposal that was already sent (§30 historical pricing, same reasoning).
  customerId: uuid("customer_id").references(() => customers.id, {
    onDelete: "set null",
  }),
  clientName: text("client_name").notNull().default(""),
  clientPhone: text("client_phone").notNull().default(""),
  clientCompany: text("client_company").notNull().default(""),
  clientAddress: text("client_address").notNull().default(""),
  projectName: text("project_name").notNull().default(""),
  language: text("language", { enum: ["ru", "uz"] })
    .notNull()
    .default("ru"),
  currency: text("currency", { enum: ["UZS", "USD", "EUR"] })
    .notNull()
    .default("UZS"),
  themeColor: text("theme_color").notNull().default("#C08A2E"),
  preparedById: uuid("prepared_by_id").references(() => adminUsers.id, {
    onDelete: "set null",
  }),
  preparedByName: text("prepared_by_name").notNull().default(""),
  preparedByPhone: text("prepared_by_phone").notNull().default(""),
  deadline: text("deadline").notNull().default(""),
  // Snapshot of the brands picked from the site's brand directory, for the
  // same reason as the client fields.
  brands: jsonb("brands").$type<ProposalBrand[]>().notNull().default([]),
  subtotalMinor: bigint("subtotal_minor", { mode: "number" })
    .notNull()
    .default(0),
  totalMinor: bigint("total_minor", { mode: "number" }).notNull().default(0),
  finalText: text("final_text").notNull().default(""),
  validityNote: text("validity_note").notNull().default(""),
  status: text("status", {
    enum: ["draft", "ready", "sent", "accepted", "rejected", "archived"],
  })
    .notNull()
    .default("draft"),
  sourceRequestId: uuid("source_request_id").references(() => requests.id, {
    onDelete: "set null",
  }),
  createdById: uuid("created_by_id").references(() => adminUsers.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  index("commercial_proposals_created_at_idx").on(table.createdAt),
  index("commercial_proposals_source_request_idx").on(table.sourceRequestId),
]);

export const commercialProposalItems = pgTable("commercial_proposal_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  proposalId: uuid("proposal_id")
    .notNull()
    .references(() => commercialProposals.id, { onDelete: "cascade" }),
  sortOrder: integer("sort_order").notNull().default(0),
  name: text("name").notNull().default(""),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url"),
  quantityMilli: integer("quantity_milli").notNull().default(1000),
  unit: text("unit", {
    enum: ["pcs", "rm", "m2", "m", "set", "service"],
  })
    .notNull()
    .default("pcs"),
  dimensions: text("dimensions").notNull().default(""),
  unitPriceMinor: bigint("unit_price_minor", { mode: "number" })
    .notNull()
    .default(0),
  totalMinor: bigint("total_minor", { mode: "number" }).notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const proposalTextTemplates = pgTable("proposal_text_templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  language: text("language", { enum: ["ru", "uz"] })
    .notNull()
    .default("ru"),
  text: text("text").notNull(),
  active: boolean("active").notNull().default(true),
  createdById: uuid("created_by_id").references(() => adminUsers.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Single-row counter behind the MH-0001 proposal numbers. Kept separate from
// order_counters because proposal numbers run continuously rather than
// resetting per year.
export const proposalCounters = pgTable("proposal_counters", {
  scope: text("scope").primaryKey(),
  seq: integer("seq").notNull().default(0),
});

export const requestItems = pgTable("request_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  requestId: uuid("request_id")
    .notNull()
    .references(() => requests.id, { onDelete: "cascade" }),
  productId: uuid("product_id").references(() => products.id, {
    onDelete: "set null",
  }),
  productName: text("product_name").notNull(),
  categorySlug: text("category_slug").notNull(),
  productSlug: text("product_slug").notNull(),
  hardwareLabel: text("hardware_label"),
  colourLabel: text("colour_label"),
  widthMetres: doublePrecision("width_metres"),
  estimate: integer("estimate"),
}, (table) => [
  index("request_items_request_idx").on(table.requestId),
]);

// ---------------------------------------------------------------------------
// Kitchen constructor (/kitchen-constructor). Everything lives in its own kc_
// tables so the rest of the site is untouched. Lengths are integer mm, money
// is integer so'm (bigint). Types for the JSON columns are in src/lib/kitchen.
// ---------------------------------------------------------------------------

export const kcMediaAssets = pgTable("kc_media_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  url: text("url").notNull(),
  kind: text("kind", { enum: ["photo", "render", "scheme"] }).notNull(),
  alt: text("alt").notNull().default(""),
  // Only approved Molly Home images are shown to clients (§2).
  approved: boolean("approved").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const kcMaterials = pgTable("kc_materials", {
  code: text("code").primaryKey(),
  kind: text("kind", { enum: ["carcass", "facade", "countertop"] }).notNull(),
  name: text("name").notNull(),
  hex: text("hex").notNull(),
  imageId: uuid("image_id").references(() => kcMediaAssets.id, { onDelete: "set null" }),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const kcModuleTypes = pgTable("kc_module_types", {
  code: text("code").primaryKey(),
  group: text("module_group", { enum: ["base", "wall", "tall", "corner", "mezzanine"] }).notNull(),
  role: text("role").notNull().default("plain"),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  imageId: uuid("image_id").references(() => kcMediaAssets.id, { onDelete: "set null" }),
  // { mode: "list" | "catalog", widths } or { mode: "range", min, max, step }
  widthRule: jsonb("width_rule").notNull(),
  defaultWidth: integer("default_width"),
  height: integer("height"),
  depth: integer("depth").notNull(),
  niche: jsonb("niche"),
  compatibleHardware: jsonb("compatible_hardware").$type<string[]>().notNull().default([]),
  approved: boolean("approved").notNull().default(false),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const kcHardwareBrands = pgTable("kc_hardware_brands", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  logoId: uuid("logo_id").references(() => kcMediaAssets.id, { onDelete: "set null" }),
  active: boolean("active").notNull().default(true),
});

export const kcHardwareItems = pgTable("kc_hardware_items", {
  code: text("code").primaryKey(),
  brand: text("brand").notNull().default(""),
  name: text("name").notNull(),
  customerSupplied: boolean("customer_supplied").notNull().default(false),
  dimensions: jsonb("dimensions"),
  active: boolean("active").notNull().default(true),
});

export const kcHandleTypes = pgTable("kc_handle_types", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  imageId: uuid("image_id").references(() => kcMediaAssets.id, { onDelete: "set null" }),
  active: boolean("active").notNull().default(true),
});

export const kcApplianceModels = pgTable("kc_appliance_models", {
  code: text("code").primaryKey(),
  category: text("category", { enum: ["hob", "oven", "microwave", "hood", "dishwasher", "fridge", "other"] }).notNull(),
  name: text("name").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  depth: integer("depth").notNull(),
  active: boolean("active").notNull().default(true),
});

export const kcServices = pgTable("kc_services", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  unit: text("unit", { enum: ["piece", "metre", "set", "sqm"] }).notNull().default("set"),
  active: boolean("active").notNull().default(true),
});

// Production standards (§5): { value, approved } per key, see ProductionSettings.
export const kcSettings = pgTable("kc_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value"),
  approved: boolean("approved").notNull().default(false),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// A published price version is never edited again: a change makes a new
// draft, and every estimate keeps the version it was calculated with (§7).
export const kcPriceVersions = pgTable("kc_price_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  label: text("label").notNull(),
  status: text("status", { enum: ["draft", "published", "archived"] }).notNull().default("draft"),
  publishedAt: timestamp("published_at"),
  publishedBy: text("published_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const kcPricingRules = pgTable("kc_pricing_rules", {
  versionId: uuid("version_id").notNull().references(() => kcPriceVersions.id, { onDelete: "cascade" }),
  // e.g. "linear.basePricePerMetre", "countertop.pieceLength", "modules"
  key: text("key").notNull(),
  value: jsonb("value"),
  approved: boolean("approved").notNull().default(false),
}, (table) => [unique().on(table.versionId, table.key)]);

export const kcProjects = pgTable("kc_projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Assigned when the project is sent: KC-2026-0001.
  number: text("number").unique(),
  // Secret part of the client's link; the project id alone opens nothing.
  accessToken: text("access_token").notNull().unique(),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
  status: text("status", {
    enum: ["draft", "new", "in_progress", "measurement", "constructor_review", "price_agreement", "contract", "closed"],
  }).notNull().default("draft"),
  // The client's own version is kept even after staff edit the project (§10).
  clientRevisionId: uuid("client_revision_id"),
  currentRevisionId: uuid("current_revision_id"),
  requestId: uuid("request_id").references(() => requests.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [index("kc_projects_status_idx").on(table.status, table.updatedAt)]);

export const kcProjectRevisions = pgTable("kc_project_revisions", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull().references(() => kcProjects.id, { onDelete: "cascade" }),
  number: integer("number").notNull(),
  authorKind: text("author_kind", { enum: ["client", "staff"] }).notNull(),
  authorId: uuid("author_id").references(() => adminUsers.id, { onDelete: "set null" }),
  reason: text("reason").notNull().default(""),
  // The whole KitchenConfig: room, openings, utilities, boiler zones, modules.
  config: jsonb("config").notNull(),
  // Issues found by the server-side check when this revision was saved.
  issues: jsonb("issues").notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [unique().on(table.projectId, table.number)]);

export const kcEstimates = pgTable("kc_estimates", {
  id: uuid("id").primaryKey().defaultRandom(),
  revisionId: uuid("revision_id").notNull().references(() => kcProjectRevisions.id, { onDelete: "cascade" }),
  priceVersionId: uuid("price_version_id").notNull().references(() => kcPriceVersions.id),
  mode: text("mode", { enum: ["quick", "exact"] }).notNull(),
  total: bigint("total", { mode: "number" }).notNull(),
  complete: boolean("complete").notNull(),
  preliminary: boolean("preliminary").notNull(),
  // The full Estimate (client-visible lines and self-purchases only) plus the
  // price rules and settings it was computed with, so it never changes later.
  snapshot: jsonb("snapshot").notNull(),
  rulesSnapshot: jsonb("rules_snapshot").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [index("kc_estimates_revision_idx").on(table.revisionId)]);

export const kcLeads = pgTable("kc_leads", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull().references(() => kcProjects.id, { onDelete: "cascade" }),
  requestId: uuid("request_id").references(() => requests.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  contactMethod: text("contact_method", { enum: ["call", "telegram", "whatsapp"] }).notNull(),
  comment: text("comment").notNull().default(""),
  consentAt: timestamp("consent_at").notNull(),
  consentVersion: text("consent_version").notNull(),
  cta: text("cta").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const kcAuditLog = pgTable("kc_audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  action: text("action").notNull(),
  actor: text("actor"),
  diff: jsonb("diff"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [index("kc_audit_log_entity_idx").on(table.entity, table.entityId, table.createdAt)]);
