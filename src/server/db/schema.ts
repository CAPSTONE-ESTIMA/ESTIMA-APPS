import {
  pgTable,
  text,
  timestamp,
  boolean,
  jsonb,
  primaryKey,
  index,
  uniqueIndex,
  integer,
  bigint,
  doublePrecision,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const user = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  systemRole: text("system_role", { enum: ["admin", "member"] }).notNull().default("member"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const rateLimit = pgTable("auth_rate_limits", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const session = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)]
);

export const account = pgTable("accounts", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const projects = pgTable("projects", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  client: text("client").notNull(),
  location: text("location"),
  startDate: text("start_date"),
  endDate: text("end_date"),
  status: text("status", { enum: ["draft", "active", "completed", "archived"] })
    .notNull()
    .default("draft"),
  configuration: jsonb("configuration").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const projectMembers = pgTable(
  "project_members",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", {
      enum: ["management", "manager", "project_control", "supervisor", "inspector", "warehouse", "planner", "viewer"],
    })
      .notNull()
      .default("viewer"),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.userId] }),
    index("project_members_user_idx").on(t.userId),
  ]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id").references(() => projects.id, { onDelete: "restrict" }),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_project_time_idx").on(t.projectId, t.createdAt)]
);

export const scaffolds = pgTable(
  "scaffolds",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    scaffoldCode: text("scaffold_code").notNull(),
    area: text("area").notNull(),
    location: text("location").notNull(),
    requester: text("requester").notNull(),
    purpose: text("purpose"),
    scaffoldType: text("scaffold_type").notNull(),
    loadClass: text("load_class").notNull(),
    lengthM: doublePrecision("length_m").notNull(),
    widthM: doublePrecision("width_m").notNull(),
    heightM: doublePrecision("height_m").notNull(),
    tagStatus: text("tag_status", { enum: ["green", "yellow", "red", "none"] })
      .notNull()
      .default("red"),
    status: text("status", {
      enum: [
        "requested",
        "approved",
        "erection",
        "ready_for_inspection",
        "inspected",
        "ready_for_use",
        "modification",
        "re_inspection",
        "dismantling",
        "closed",
      ],
    })
      .notNull()
      .default("requested"),
    requiredDate: text("required_date"),
    lastInspectionDate: text("last_inspection_date"),
    nextInspectionDate: text("next_inspection_date"),
    notes: text("notes"),
    /** Optional link to a contract Work Item (SCRUM-58). */
    workItemId: text("work_item_id").references((): AnyPgColumn => workItems.id, { onDelete: "set null" }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("scaffolds_project_code_uq").on(t.projectId, t.scaffoldCode),
    index("scaffolds_project_status_idx").on(t.projectId, t.status),
    index("scaffolds_work_item_idx").on(t.workItemId),
  ]
);

export const insulationWorks = pgTable(
  "insulation_works",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    workCode: text("work_code").notNull(),
    area: text("area").notNull(),
    workPackage: text("work_package").notNull(),
    equipmentOrLine: text("equipment_or_line").notNull(),
    insulationType: text("insulation_type", {
      enum: ["hot", "cold", "cryogenic", "acoustic", "personnel_protection", "heat_tracing"],
    })
      .notNull()
      .default("hot"),
    material: text("material").notNull(),
    thicknessMm: integer("thickness_mm").notNull(),
    claddingType: text("cladding_type").notNull(),
    dimension: text("dimension"),
    /** Sub-kategori template client (SCRUM-85); null = data lama, "perlu dilengkapi". */
    equipmentCategory: text("equipment_category", {
      enum: [
        "storage_tank",
        "vessel",
        "filter",
        "pumps",
        "reactor",
        "process_package",
        "blower",
        "kettles",
        "piping",
        "fittings",
        "valves",
        "tubing",
        "accessories",
        "other",
      ],
    }),
    /** Nominal pipe size as written on the sheet, e.g. `3/4"` (SCRUM-85). */
    pipeSizeInch: text("pipe_size_inch"),
    /** Pipe OD in mm used by the surface-area formula (SCRUM-85). */
    pipeOdMm: doublePrecision("pipe_od_mm"),
    /** Jumlah item/ea (kolom ITEM di template, SCRUM-85). */
    itemCount: integer("item_count"),
    /** Harga satuan kontrak per M² (Rp), basis kolom "Total Harga" & bobot WF (SCRUM-86). */
    unitRate: doublePrecision("unit_rate"),
    quantity: doublePrecision("quantity").notNull(),
    unit: text("unit", { enum: ["m2", "m", "m3", "pcs", "lot"] })
      .notNull()
      .default("m2"),
    status: text("status", {
      enum: [
        "not_started",
        "material_ready",
        "surface_ready",
        "insulation_installed",
        "cladding_installed",
        "qc_inspection",
        "punch_list",
        "completed",
      ],
    })
      .notNull()
      .default("not_started"),
    progressPercent: integer("progress_percent").notNull().default(0),
    notes: text("notes"),
    /** Optional link to a contract Work Item (SCRUM-58). */
    workItemId: text("work_item_id").references((): AnyPgColumn => workItems.id, { onDelete: "set null" }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("insulation_project_code_uq").on(t.projectId, t.workCode),
    index("insulation_project_status_idx").on(t.projectId, t.status),
    index("insulation_work_item_idx").on(t.workItemId),
    index("insulation_project_category_idx").on(t.projectId, t.insulationType, t.equipmentCategory),
  ]
);

export const planningActivities = pgTable(
  "planning_activities",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    activityCode: text("activity_code").notNull(),
    name: text("name").notNull(),
    area: text("area").notNull(),
    workPackage: text("work_package").notNull(),
    discipline: text("discipline", {
      enum: ["scaffolding", "insulation", "general", "qa_qc"],
    })
      .notNull()
      .default("scaffolding"),
    weightPercent: doublePrecision("weight_percent").notNull().default(1),
    plannedStart: text("planned_start").notNull(),
    plannedFinish: text("planned_finish").notNull(),
    actualStart: text("actual_start"),
    actualFinish: text("actual_finish"),
    plannedProgress: integer("planned_progress").notNull().default(0),
    actualProgress: integer("actual_progress").notNull().default(0),
    status: text("status", {
      enum: ["not_started", "on_track", "at_risk", "delayed", "completed"],
    })
      .notNull()
      .default("not_started"),
    constraints: text("constraints"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("planning_project_code_uq").on(t.projectId, t.activityCode),
    index("planning_project_status_idx").on(t.projectId, t.status),
  ]
);

export const dailyReports = pgTable(
  "daily_reports",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    reportCode: text("report_code").notNull(),
    reportDate: text("report_date").notNull(),
    shift: text("shift", { enum: ["day", "night"] }).notNull().default("day"),
    weather: text("weather", {
      enum: ["clear", "cloudy", "rain", "storm", "high_wind"],
    })
      .notNull()
      .default("clear"),
    area: text("area").notNull(),
    supervisorName: text("supervisor_name").notNull(),
    manpowerCount: integer("manpower_count").notNull().default(0),
    regularHours: doublePrecision("regular_hours").notNull().default(0),
    overtimeHours: doublePrecision("overtime_hours").notNull().default(0),
    activitiesSummary: text("activities_summary").notNull(),
    constraints: text("constraints"),
    safetyNotes: text("safety_notes"),
    status: text("status", { enum: ["draft", "submitted", "approved", "rejected"] })
      .notNull()
      .default("draft"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("daily_reports_project_code_uq").on(t.projectId, t.reportCode),
    index("daily_reports_project_date_idx").on(t.projectId, t.reportDate),
  ]
);

export const manpowerRecords = pgTable(
  "manpower_records",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    employeeCode: text("employee_code").notNull(),
    fullName: text("full_name").notNull(),
    position: text("position").notNull(),
    trade: text("trade", {
      enum: ["scaffolding", "insulation", "cladding", "qa_qc", "hse", "helper", "supervision"],
    })
      .notNull()
      .default("scaffolding"),
    crew: text("crew").notNull(),
    certification: text("certification"),
    certExpiry: text("cert_expiry"),
    mobilizationDate: text("mobilization_date"),
    regularHoursTotal: doublePrecision("regular_hours_total").notNull().default(0),
    overtimeHoursTotal: doublePrecision("overtime_hours_total").notNull().default(0),
    status: text("status", {
      enum: ["active", "standby", "on_leave", "demobilized"],
    })
      .notNull()
      .default("active"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("manpower_project_code_uq").on(t.projectId, t.employeeCode),
    index("manpower_project_status_idx").on(t.projectId, t.status),
  ]
);

export const materials = pgTable(
  "materials",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    materialCode: text("material_code").notNull(),
    name: text("name").notNull(),
    category: text("category", {
      enum: ["scaffolding", "insulation", "cladding", "consumables", "ppe_tools"],
    })
      .notNull()
      .default("insulation"),
    warehouse: text("warehouse").notNull(),
    unit: text("unit").notNull(),
    stockAvailable: doublePrecision("stock_available").notNull().default(0),
    stockReserved: doublePrecision("stock_reserved").notNull().default(0),
    stockIssued: doublePrecision("stock_issued").notNull().default(0),
    minStock: doublePrecision("min_stock").notNull().default(10),
    lifecycleStatus: text("lifecycle_status", {
      enum: ["available", "reserved", "issued", "installed", "returned", "damaged_lost"],
    })
      .notNull()
      .default("available"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("materials_project_code_uq").on(t.projectId, t.materialCode),
    index("materials_project_cat_idx").on(t.projectId, t.category),
  ]
);

/**
 * Permintaan & Mutasi Gudang (PRD 4.8 — SCRUM-67/68).
 * - request: kebutuhan material lapangan tertaut Work Item; TIDAK mengubah saldo stok.
 * - issue / return: mutasi gudang tervalidasi saldo (lihat src/lib/material-rules.ts).
 */
export const materialTransactions = pgTable(
  "material_transactions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    materialId: text("material_id")
      .notNull()
      .references(() => materials.id, { onDelete: "cascade" }),
    workItemId: text("work_item_id").references((): AnyPgColumn => workItems.id, { onDelete: "set null" }),
    type: text("type", { enum: ["request", "issue", "return"] }).notNull(),
    qty: doublePrecision("qty").notNull(),
    /** Status permintaan: pending → fulfilled / cancelled. Issue & return selalu "posted". */
    status: text("status", { enum: ["pending", "fulfilled", "cancelled", "posted"] })
      .notNull()
      .default("pending"),
    /** Issue yang memenuhi sebuah request menautkan request tsb. */
    requestId: text("request_id").references((): AnyPgColumn => materialTransactions.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("material_tx_project_type_idx").on(t.projectId, t.type, t.status),
    index("material_tx_material_idx").on(t.materialId),
    index("material_tx_work_item_idx").on(t.workItemId),
  ]
);

export const qaInspections = pgTable(
  "qa_inspections",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    inspectionCode: text("inspection_code").notNull(),
    recordType: text("record_type", { enum: ["inspection", "ncr"] })
      .notNull()
      .default("inspection"),
    discipline: text("discipline", {
      enum: ["scaffolding", "insulation", "material", "work_package"],
    })
      .notNull()
      .default("scaffolding"),
    referenceCode: text("reference_code").notNull(),
    area: text("area").notNull(),
    title: text("title").notNull(),
    inspectorName: text("inspector_name").notNull(),
    inspectionDate: text("inspection_date").notNull(),
    result: text("result", {
      enum: ["pending", "passed", "conditional", "failed", "re_inspection"],
    })
      .notNull()
      .default("pending"),
    clientApproval: text("client_approval", {
      enum: ["pending", "approved", "rejected", "na"],
    })
      .notNull()
      .default("pending"),
    findings: text("findings"),
    correctiveAction: text("corrective_action"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("qa_project_code_uq").on(t.projectId, t.inspectionCode),
    index("qa_project_result_idx").on(t.projectId, t.result),
  ]
);

export const punchItems = pgTable(
  "punch_items",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    punchCode: text("punch_code").notNull(),
    area: text("area").notNull(),
    referenceCode: text("reference_code").notNull(),
    category: text("category", { enum: ["cat_a", "cat_b", "cat_c"] })
      .notNull()
      .default("cat_a"),
    priority: text("priority", { enum: ["critical", "high", "medium", "low"] })
      .notNull()
      .default("high"),
    description: text("description").notNull(),
    picName: text("pic_name").notNull(),
    dueDate: text("due_date").notNull(),
    correctiveAction: text("corrective_action"),
    /** Supervisor yang ditugaskan (tim pelaksana rework) — SCRUM-62. */
    assigneeUserId: text("assignee_user_id").references(() => user.id, { onDelete: "set null" }),
    reworkNotes: text("rework_notes"),
    reworkSubmittedAt: timestamp("rework_submitted_at", { withTimezone: true }),
    reworkSubmittedBy: text("rework_submitted_by").references(() => user.id, { onDelete: "set null" }),
    /** Verifikasi & closure oleh Inspector (SCRUM-63). */
    verificationNotes: text("verification_notes"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedBy: text("closed_by").references(() => user.id, { onDelete: "set null" }),
    status: text("status", {
      enum: [
        "open",
        "assigned",
        "rework",
        "ready_for_inspection",
        "re_inspection",
        "rejected",
        "closed",
      ],
    })
      .notNull()
      .default("open"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("punch_project_code_uq").on(t.projectId, t.punchCode),
    index("punch_project_status_idx").on(t.projectId, t.status),
    index("punch_project_assignee_idx").on(t.projectId, t.assigneeUserId),
  ]
);

export const hseRecords = pgTable(
  "hse_records",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    recordCode: text("record_code").notNull(),
    recordType: text("record_type", {
      enum: ["tbt", "ptw", "observation", "incident", "audit"],
    })
      .notNull()
      .default("tbt"),
    recordDate: text("record_date").notNull(),
    area: text("area").notNull(),
    title: text("title").notNull(),
    picName: text("pic_name").notNull(),
    attendeesCount: integer("attendees_count").notNull().default(0),
    severity: text("severity", {
      enum: ["info", "low", "medium", "high", "critical"],
    })
      .notNull()
      .default("info"),
    status: text("status", { enum: ["open", "in_progress", "closed"] })
      .notNull()
      .default("open"),
    details: text("details"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("hse_project_code_uq").on(t.projectId, t.recordCode),
    index("hse_project_date_idx").on(t.projectId, t.recordDate),
  ]
);

export const commercialItems = pgTable(
  "commercial_items",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    itemCode: text("item_code").notNull(),
    itemType: text("item_type", {
      enum: ["boq", "variation_order", "progress_billing", "cost_entry"],
    })
      .notNull()
      .default("boq"),
    title: text("title").notNull(),
    workPackage: text("work_package").notNull(),
    unit: text("unit").notNull(),
    quantity: doublePrecision("quantity").notNull().default(1),
    unitRateIdr: doublePrecision("unit_rate_idr").notNull().default(0),
    billedPercent: integer("billed_percent").notNull().default(0),
    status: text("status", {
      enum: ["draft", "submitted", "approved", "invoiced", "paid", "rejected"],
    })
      .notNull()
      .default("draft"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("commercial_project_code_uq").on(t.projectId, t.itemCode),
    index("commercial_project_type_idx").on(t.projectId, t.itemType),
  ]
);

export const projectDocuments = pgTable(
  "project_documents",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    docNumber: text("doc_number").notNull(),
    title: text("title").notNull(),
    category: text("category", {
      enum: ["drawing", "isometric", "itp", "method_statement", "certificate", "transmittal", "other"],
    })
      .notNull()
      .default("drawing"),
    discipline: text("discipline").notNull(),
    revision: text("revision").notNull().default("Rev 0"),
    authorName: text("author_name").notNull(),
    issueDate: text("issue_date").notNull(),
    fileUrl: text("file_url"),
    status: text("status", {
      enum: ["draft", "for_review", "approved", "superseded"],
    })
      .notNull()
      .default("draft"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("documents_project_code_uq").on(t.projectId, t.docNumber),
    index("documents_project_cat_idx").on(t.projectId, t.category),
  ]
);

/**
 * WBS Nodes (UC-05 / SCRUM-48): hierarchical project breakdown (area / work_package / discipline).
 */
export const wbsNodes = pgTable(
  "wbs_nodes",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    parentId: text("parent_id"),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nodeType: text("node_type", {
      enum: ["area", "work_package", "discipline"],
    })
      .notNull()
      .default("work_package"),
    discipline: text("discipline", {
      enum: ["scaffolding", "insulation", "general"],
    })
      .notNull()
      .default("general"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("wbs_nodes_project_code_uq").on(t.projectId, t.code),
    index("wbs_nodes_project_parent_idx").on(t.projectId, t.parentId),
  ]
);

/**
 * Work Items (UC-05 / SCRUM-49): canonical contract work items linked to a WBS node.
 */
export const workItems = pgTable(
  "work_items",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    wbsNodeId: text("wbs_node_id")
      .notNull()
      .references(() => wbsNodes.id, { onDelete: "cascade" }),
    itemCode: text("item_code").notNull(),
    equipmentOrTag: text("equipment_or_tag"),
    description: text("description").notNull(),
    discipline: text("discipline", {
      enum: ["scaffolding", "insulation", "general"],
    })
      .notNull()
      .default("scaffolding"),
    uom: text("uom").notNull().default("m2"),
    contractQty: doublePrecision("contract_qty").notNull().default(0),
    weightFactor: doublePrecision("weight_factor").notNull().default(1),
    plannedQtyToDate: doublePrecision("planned_qty_to_date").notNull().default(0),
    status: text("status", { enum: ["active", "completed", "on_hold"] })
      .notNull()
      .default("active"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("work_items_project_code_uq").on(t.projectId, t.itemCode),
    index("work_items_project_wbs_idx").on(t.projectId, t.wbsNodeId),
  ]
);

/**
 * Progress Entries (UC-06/07/08 — SCRUM-51..53): quantity submitted per Work Item per period.
 * Only `approved` rows count toward Approved Actual (see src/lib/progress-engine.ts).
 */
export const progressEntries = pgTable(
  "progress_entries",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    workItemId: text("work_item_id")
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    periodLabel: text("period_label").notNull(),
    entryDate: text("entry_date").notNull(),
    qtyThisPeriod: doublePrecision("qty_this_period").notNull().default(0),
    evidenceUrl: text("evidence_url"),
    remarks: text("remarks"),
    overrunClassification: text("overrun_classification", {
      enum: [
        "none",
        "revised_quantity",
        "variation",
        "approved_overrun",
        "measurement_adjustment",
        "correction",
      ],
    })
      .notNull()
      .default("none"),
    status: text("status", { enum: ["draft", "submitted", "approved", "returned"] })
      .notNull()
      .default("submitted"),
    reviewNotes: text("review_notes"),
    reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    sourceBatchId: text("source_batch_id"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("progress_entries_project_status_idx").on(t.projectId, t.status),
    index("progress_entries_work_item_idx").on(t.workItemId),
  ]
);

/**
 * Manpower Daily Timesheets (UC-13 / SCRUM-65):
 * Daily regular & overtime hours per personnel per date (0 < regular + overtime <= 24).
 */
export const manpowerTimesheets = pgTable(
  "manpower_timesheets",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    manpowerId: text("manpower_id")
      .notNull()
      .references(() => manpowerRecords.id, { onDelete: "cascade" }),
    workDate: text("work_date").notNull(),
    regularHours: doublePrecision("regular_hours").notNull().default(0),
    overtimeHours: doublePrecision("overtime_hours").notNull().default(0),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("manpower_timesheets_person_date_uq").on(t.projectId, t.manpowerId, t.workDate),
    index("manpower_timesheets_project_date_idx").on(t.projectId, t.workDate),
  ]
);

/**
 * Excel Import Profiles (UC-15 / SCRUM-71):
 * Configurable column mapping profiles per project, strictly decoupled from
 * project calculation rules (`projects.configuration.calculationRule`).
 */
export const excelImportProfiles = pgTable(
  "excel_import_profiles",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    version: text("version").notNull().default("v1.0"),
    sheetName: text("sheet_name").notNull().default("Progress"),
    headerRow: integer("header_row").notNull().default(1),
    dataStartRow: integer("data_start_row").notNull().default(2),
    dateFormat: text("date_format").notNull().default("YYYY-MM-DD"),
    columnMapping: jsonb("column_mapping").$type<Record<string, unknown>>().notNull().default({}),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("excel_profiles_project_name_uq").on(t.projectId, t.name, t.version),
  ]
);

/**
 * Excel Import Batches (UC-15 / SCRUM-74):
 * Atomic commit record for 5-stage spreadsheet import; linked progress entries
 * are stored in `progress_entries` (`source_batch_id`) with status `submitted`.
 */
export const excelImportBatches = pgTable(
  "excel_import_batches",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    profileId: text("profile_id").references(() => excelImportProfiles.id, {
      onDelete: "set null",
    }),
    profileName: text("profile_name").notNull(),
    periodLabel: text("period_label").notNull(),
    fileName: text("file_name").notNull(),
    checksumSha256: text("checksum_sha256").notNull(),
    totalRows: integer("total_rows").notNull().default(0),
    validRows: integer("valid_rows").notNull().default(0),
    warningRows: integer("warning_rows").notNull().default(0),
    rejectedRows: integer("rejected_rows").notNull().default(0),
    status: text("status", { enum: ["committed", "cancelled"] })
      .notNull()
      .default("committed"),
    uploadedBy: text("uploaded_by").references(() => user.id, { onDelete: "set null" }),
    committedAt: timestamp("committed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("excel_batches_project_time_idx").on(t.projectId, t.committedAt)]
);
