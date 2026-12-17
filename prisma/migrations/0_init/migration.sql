-- Baseline migration (26 Azar 1405 / 2026-12-17).
-- Generated from prisma/schema.prisma with Prisma 5.22
-- (prisma migrate diff --from-empty --to-schema-datamodel) after verifying
-- the live database schema matches schema.prisma exactly (empty diff).
-- On the live database this migration is marked applied with
-- `prisma migrate resolve --applied 0_init` and is never executed there.
-- The five partial unique indexes at the end cannot be expressed in
-- schema.prisma; they are part of the baseline so a fresh database gets
-- them too. WARNING: `prisma migrate dev` does not know these indexes and
-- may generate DROP INDEX statements for them in future migrations —
-- always review generated SQL and remove such drops before applying.

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('OWNER', 'AGENT');

-- CreateEnum
CREATE TYPE "CustomerType" AS ENUM ('BUYER', 'SELLER', 'TENANT', 'OWNER');

-- CreateEnum
CREATE TYPE "CustomerTemperature" AS ENUM ('HOT', 'WARM', 'COLD');

-- CreateEnum
CREATE TYPE "PhonebookGroup" AS ENUM ('BUILDER', 'OWNER', 'BUYER', 'COLLEAGUE', 'OTHER');

-- CreateEnum
CREATE TYPE "PropertyType" AS ENUM ('APARTMENT', 'VILLA', 'OFFICE', 'LAND', 'SHOP', 'KOLANGI', 'COMMERCIAL');

-- CreateEnum
CREATE TYPE "PropertyDealType" AS ENUM ('SALE', 'RENT');

-- CreateEnum
CREATE TYPE "PropertyStatus" AS ENUM ('ACTIVE', 'RESERVED', 'SOLD', 'RENTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PropertyVisibility" AS ENUM ('TEAM_VISIBLE', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "ViewingStatus" AS ENUM ('SCHEDULED', 'DONE', 'CANCELED');

-- CreateEnum
CREATE TYPE "VisitRating" AS ENUM ('LIKED', 'MIXED', 'NOT_INTERESTED');

-- CreateEnum
CREATE TYPE "SessionCardStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SessionCardOutcome" AS ENUM ('SUCCESSFUL', 'UNSUCCESSFUL');

-- CreateEnum
CREATE TYPE "CustomerPipelineStage" AS ENUM ('NEW', 'INITIAL_CONTACT', 'QUALIFIED', 'VIEWING', 'CONTRACT', 'WON', 'FAILED', 'LOST');

-- CreateEnum
CREATE TYPE "LostReasonCategory" AS ENUM ('CUSTOMER_WITHDREW', 'PRICE_REJECTED', 'NO_RESPONSE', 'NO_SUITABLE_PROPERTY', 'OTHER');

-- CreateEnum
CREATE TYPE "NotificationPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH');

-- CreateEnum
CREATE TYPE "CustomerSource" AS ENUM ('INSTAGRAM', 'DIVAR', 'DIRECT_CALL', 'REFERRAL', 'SIGN_BOARD', 'WEBSITE', 'IN_PERSON', 'ADVERTISEMENT', 'OTHER', 'FILE_FINDING');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('MATCH_SUGGESTION', 'FOLLOW_UP_OVERDUE', 'VIEWING_REMINDER', 'ACCESS_GRANTED', 'CUSTOMER_TRANSFERRED', 'SESSION_CARD', 'ADVERTISED', 'CONTRACT_RENEWAL');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('CALL', 'MESSAGE', 'MEETING', 'NOTE', 'APPRAISAL', 'ADVERTISED', 'SESSION_CARD', 'VIEWING_DONE', 'STAGE_CHANGE', 'OTHER');

-- CreateEnum
CREATE TYPE "AttendanceSession" AS ENUM ('MORNING', 'EVENING');

-- CreateEnum
CREATE TYPE "LeaveScope" AS ENUM ('MORNING', 'EVENING', 'FULL_DAY');

-- CreateEnum
CREATE TYPE "DealStatus" AS ENUM ('PENDING', 'COMPLETED', 'CANCELED');

-- CreateEnum
CREATE TYPE "CashboxType" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "BackupKind" AS ENUM ('MANUAL', 'NIGHTLY');

-- CreateEnum
CREATE TYPE "BackupStatus" AS ENUM ('OK', 'FAILED');

-- CreateEnum
CREATE TYPE "ContractKind" AS ENUM ('SALE', 'RENT');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'AGENT',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isContractManager" BOOLEAN NOT NULL DEFAULT false,
    "permissions" JSONB NOT NULL DEFAULT '{}',
    "tokenVersion" INTEGER NOT NULL DEFAULT 1,
    "lastActivityAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "type" "CustomerType" NOT NULL,
    "stage" "CustomerPipelineStage" NOT NULL DEFAULT 'NEW',
    "temperature" "CustomerTemperature" NOT NULL DEFAULT 'WARM',
    "source" "CustomerSource",
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "preferredType" TEXT,
    "preferredDealType" "PropertyDealType",
    "preferredArea" TEXT,
    "preferredAreas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferredBeds" INTEGER,
    "preferredSizeMin" DOUBLE PRECISION,
    "preferredSizeMax" DOUBLE PRECISION,
    "budgetMin" BIGINT,
    "budgetMax" BIGINT,
    "budgetMaxMonthly" BIGINT,
    "description" TEXT,
    "nextFollowUpAt" TIMESTAMP(3),
    "needsManagerReview" BOOLEAN NOT NULL DEFAULT false,
    "managerReviewReason" TEXT,
    "managerReviewRequestedAt" TIMESTAMP(3),
    "lostReasonCategory" "LostReasonCategory",
    "lostReasonDetail" TEXT,
    "lostAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "assignedAgentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhonebookContact" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "phone2" TEXT,
    "email" TEXT,
    "group" "PhonebookGroup" NOT NULL DEFAULT 'OTHER',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "isVip" BOOLEAN NOT NULL DEFAULT false,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhonebookContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerTransfer" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "fromAgentId" TEXT,
    "toAgentId" TEXT,
    "byUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSetting" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Leave" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "scope" "LeaveScope" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Leave_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearnedOfficeIp" (
    "id" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "learnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "learnedFromUserId" TEXT,

    CONSTRAINT "LearnedOfficeIp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "session" "AttendanceSession" NOT NULL,
    "checkInAt" TIMESTAMP(3),
    "checkOutAt" TIMESTAMP(3),
    "checkInLat" DOUBLE PRECISION,
    "checkInLng" DOUBLE PRECISION,
    "checkInDistanceM" INTEGER,
    "checkOutLat" DOUBLE PRECISION,
    "checkOutLng" DOUBLE PRECISION,
    "checkOutDistanceM" INTEGER,
    "lateMinutes" INTEGER,
    "lateReason" TEXT,
    "checkOutReason" TEXT,
    "checkOutBySystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Property" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "dealType" "PropertyDealType" NOT NULL,
    "salePriceToman" BIGINT,
    "depositToman" BIGINT,
    "monthlyRentToman" BIGINT,
    "status" "PropertyStatus" NOT NULL DEFAULT 'ACTIVE',
    "source" "CustomerSource",
    "sizeSqm" DOUBLE PRECISION,
    "beds" INTEGER,
    "builtYear" INTEGER,
    "floor" INTEGER,
    "totalFloors" INTEGER,
    "unitsPerFloor" INTEGER,
    "unitCount" INTEGER,
    "landSizeSqm" DOUBLE PRECISION,
    "passageWidth" DOUBLE PRECISION,
    "buildingFrontage" DOUBLE PRECISION,
    "buildingFloors" INTEGER,
    "hasParking" BOOLEAN NOT NULL DEFAULT false,
    "hasStorage" BOOLEAN NOT NULL DEFAULT false,
    "hasElevator" BOOLEAN NOT NULL DEFAULT false,
    "hasTerrace" BOOLEAN NOT NULL DEFAULT false,
    "hasRenovated" BOOLEAN NOT NULL DEFAULT false,
    "isNewBuild" BOOLEAN NOT NULL DEFAULT false,
    "region" TEXT NOT NULL,
    "address" TEXT,
    "description" TEXT,
    "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isAdvertised" BOOLEAN NOT NULL DEFAULT false,
    "nextOwnerFollowUpAt" TIMESTAMP(3),
    "isAppraised" BOOLEAN NOT NULL DEFAULT false,
    "appraisedById" TEXT,
    "appraisedAt" TIMESTAMP(3),
    "ownerId" TEXT NOT NULL,
    "listedById" TEXT NOT NULL,
    "visibility" "PropertyVisibility" NOT NULL DEFAULT 'TEAM_VISIBLE',
    "isOfficeFile" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Property_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyAccess" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "grantedById" TEXT NOT NULL,
    "reason" TEXT,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "PropertyAccess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Viewing" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3),
    "status" "ViewingStatus" NOT NULL DEFAULT 'SCHEDULED',
    "feedback" TEXT,
    "rating" "VisitRating",
    "reportComment" TEXT,
    "reportedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Viewing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionCard" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "propertyId" TEXT,
    "advisorId" TEXT NOT NULL,
    "contractManagerId" TEXT,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "cashAmountToman" BIGINT,
    "depositAmountToman" BIGINT,
    "rentAmountToman" BIGINT,
    "intent" TEXT,
    "sellerShiriniToman" BIGINT,
    "depositPaid" BOOLEAN,
    "depositMethod" TEXT,
    "commissionToman" BIGINT,
    "paymentTerms" TEXT,
    "notes" TEXT,
    "status" "SessionCardStatus" NOT NULL DEFAULT 'PENDING',
    "outcome" "SessionCardOutcome",
    "managerNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SessionCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionCardCoAdvisor" (
    "id" TEXT NOT NULL,
    "sessionCardId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SessionCardCoAdvisor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deal" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "status" "DealStatus" NOT NULL DEFAULT 'PENDING',
    "contractAt" TIMESTAMP(3),
    "notes" TEXT,
    "commissionToman" BIGINT,
    "commissionPercent" DOUBLE PRECISION,
    "taxRatePct" DOUBLE PRECISION,
    "sellerShiriniToman" BIGINT,
    "buyerShiriniToman" BIGINT,
    "discountToman" BIGINT,
    "sellerCommissionToman" BIGINT,
    "sellerCommissionPercent" DOUBLE PRECISION,
    "buyerCommissionToman" BIGINT,
    "buyerCommissionPercent" DOUBLE PRECISION,
    "sellerReceivedToman" BIGINT,
    "buyerReceivedToman" BIGINT,
    "sellerDiscountToman" BIGINT,
    "buyerDiscountToman" BIGINT,
    "commissionPaid" BOOLEAN NOT NULL DEFAULT false,
    "commissionPaidAt" TIMESTAMP(3),
    "officePct" DECIMAL(5,2) NOT NULL DEFAULT 50,
    "officeShiriniPct" DECIMAL(5,2),
    "dealSalePriceToman" BIGINT,
    "dealDepositToman" BIGINT,
    "dealMonthlyRentToman" BIGINT,
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Deal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealShare" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "pct" DECIMAL(5,2) NOT NULL,
    "shiriniPct" DECIMAL(5,2),
    "settled" BOOLEAN NOT NULL DEFAULT false,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DealShare_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashboxEntry" (
    "id" TEXT NOT NULL,
    "type" "CashboxType" NOT NULL,
    "amount" BIGINT NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dealId" TEXT,
    "shareId" TEXT,

    CONSTRAINT "CashboxEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FollowUp" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "doneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Task" (
    "id" TEXT NOT NULL,
    "relatedType" TEXT,
    "relatedId" TEXT,
    "title" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3),
    "priority" INTEGER NOT NULL DEFAULT 0,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "assignedAgentId" TEXT NOT NULL,
    "customerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Note" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL,
    "remindAt" TIMESTAMP(3),
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "priority" "NotificationPriority" NOT NULL DEFAULT 'NORMAL',
    "relatedType" TEXT,
    "relatedId" TEXT,
    "message" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activity" (
    "id" TEXT NOT NULL,
    "type" "ActivityType" NOT NULL,
    "agentId" TEXT NOT NULL,
    "customerId" TEXT,
    "propertyId" TEXT,
    "description" TEXT,
    "durationMinutes" INTEGER,
    "costToman" INTEGER,
    "oldValue" TEXT,
    "newValue" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchDismissal" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "dismissedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchDismissal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceHistory" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "oldValue" BIGINT,
    "newValue" BIGINT,
    "changedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiErrorLog" (
    "id" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiErrorLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetCode" (
    "phone" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PasswordResetCode_pkey" PRIMARY KEY ("phone")
);

-- CreateTable
CREATE TABLE "RateLimitHit" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitHit_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "BackupLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "userName" TEXT NOT NULL,
    "kind" "BackupKind" NOT NULL,
    "destination" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "sizeBytes" BIGINT,
    "status" "BackupStatus" NOT NULL DEFAULT 'OK',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BackupLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contract" (
    "id" TEXT NOT NULL,
    "kind" "ContractKind" NOT NULL,
    "data" JSONB NOT NULL,
    "partyAName" TEXT,
    "partyBName" TEXT,
    "customerAId" TEXT,
    "customerBId" TEXT,
    "propertyId" TEXT,
    "rentEndAt" TIMESTAMP(3),
    "reminded2mAt" TIMESTAMP(3),
    "reminded1mAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contract_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE INDEX "Customer_assignedAgentId_idx" ON "Customer"("assignedAgentId");

-- CreateIndex
CREATE INDEX "Customer_stage_idx" ON "Customer"("stage");

-- CreateIndex
CREATE INDEX "Customer_type_temperature_idx" ON "Customer"("type", "temperature");

-- CreateIndex
CREATE INDEX "Customer_name_idx" ON "Customer"("name");

-- CreateIndex
CREATE INDEX "Customer_assignedAgentId_deletedAt_stage_idx" ON "Customer"("assignedAgentId", "deletedAt", "stage");

-- CreateIndex
CREATE INDEX "Customer_nextFollowUpAt_idx" ON "Customer"("nextFollowUpAt");

-- CreateIndex
CREATE INDEX "Customer_deletedAt_createdAt_idx" ON "Customer"("deletedAt", "createdAt");

-- CreateIndex
CREATE INDEX "PhonebookContact_ownerId_idx" ON "PhonebookContact"("ownerId");

-- CreateIndex
CREATE INDEX "PhonebookContact_group_idx" ON "PhonebookContact"("group");

-- CreateIndex
CREATE INDEX "PhonebookContact_name_idx" ON "PhonebookContact"("name");

-- CreateIndex
CREATE INDEX "PhonebookContact_deletedAt_createdAt_idx" ON "PhonebookContact"("deletedAt", "createdAt");

-- CreateIndex
CREATE INDEX "CustomerTransfer_customerId_createdAt_idx" ON "CustomerTransfer"("customerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AppSetting_key_key" ON "AppSetting"("key");

-- CreateIndex
CREATE INDEX "Leave_date_idx" ON "Leave"("date");

-- CreateIndex
CREATE INDEX "Leave_userId_date_idx" ON "Leave"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Leave_userId_date_scope_key" ON "Leave"("userId", "date", "scope");

-- CreateIndex
CREATE UNIQUE INDEX "LearnedOfficeIp_ip_key" ON "LearnedOfficeIp"("ip");

-- CreateIndex
CREATE INDEX "LearnedOfficeIp_expiresAt_idx" ON "LearnedOfficeIp"("expiresAt");

-- CreateIndex
CREATE INDEX "Attendance_date_idx" ON "Attendance"("date");

-- CreateIndex
CREATE INDEX "Attendance_userId_date_idx" ON "Attendance"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_userId_date_session_key" ON "Attendance"("userId", "date", "session");

-- CreateIndex
CREATE UNIQUE INDEX "Property_code_key" ON "Property"("code");

-- CreateIndex
CREATE INDEX "Property_listedById_idx" ON "Property"("listedById");

-- CreateIndex
CREATE INDEX "Property_region_idx" ON "Property"("region");

-- CreateIndex
CREATE INDEX "Property_type_idx" ON "Property"("type");

-- CreateIndex
CREATE INDEX "Property_dealType_idx" ON "Property"("dealType");

-- CreateIndex
CREATE INDEX "Property_status_visibility_idx" ON "Property"("status", "visibility");

-- CreateIndex
CREATE INDEX "Property_dealType_status_idx" ON "Property"("dealType", "status");

-- CreateIndex
CREATE INDEX "Property_region_type_dealType_status_deletedAt_idx" ON "Property"("region", "type", "dealType", "status", "deletedAt");

-- CreateIndex
CREATE INDEX "Property_source_idx" ON "Property"("source");

-- CreateIndex
CREATE INDEX "Property_ownerId_idx" ON "Property"("ownerId");

-- CreateIndex
CREATE INDEX "Property_appraisedById_idx" ON "Property"("appraisedById");

-- CreateIndex
CREATE INDEX "Property_deletedAt_createdAt_idx" ON "Property"("deletedAt", "createdAt");

-- CreateIndex
CREATE INDEX "PropertyAccess_revokedAt_expiresAt_idx" ON "PropertyAccess"("revokedAt", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyAccess_propertyId_userId_key" ON "PropertyAccess"("propertyId", "userId");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_createdAt_idx" ON "AuditLog"("entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "Viewing_agentId_idx" ON "Viewing"("agentId");

-- CreateIndex
CREATE INDEX "Viewing_propertyId_idx" ON "Viewing"("propertyId");

-- CreateIndex
CREATE INDEX "Viewing_customerId_idx" ON "Viewing"("customerId");

-- CreateIndex
CREATE INDEX "Viewing_status_startAt_idx" ON "Viewing"("status", "startAt");

-- CreateIndex
CREATE INDEX "SessionCard_advisorId_idx" ON "SessionCard"("advisorId");

-- CreateIndex
CREATE INDEX "SessionCard_contractManagerId_idx" ON "SessionCard"("contractManagerId");

-- CreateIndex
CREATE INDEX "SessionCard_status_scheduledAt_idx" ON "SessionCard"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "SessionCard_customerId_idx" ON "SessionCard"("customerId");

-- CreateIndex
CREATE INDEX "SessionCard_propertyId_idx" ON "SessionCard"("propertyId");

-- CreateIndex
CREATE INDEX "SessionCardCoAdvisor_sessionCardId_idx" ON "SessionCardCoAdvisor"("sessionCardId");

-- CreateIndex
CREATE INDEX "SessionCardCoAdvisor_userId_idx" ON "SessionCardCoAdvisor"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SessionCardCoAdvisor_sessionCardId_userId_key" ON "SessionCardCoAdvisor"("sessionCardId", "userId");

-- CreateIndex
CREATE INDEX "Deal_customerId_status_idx" ON "Deal"("customerId", "status");

-- CreateIndex
CREATE INDEX "Deal_propertyId_status_idx" ON "Deal"("propertyId", "status");

-- CreateIndex
CREATE INDEX "Deal_agentId_status_idx" ON "Deal"("agentId", "status");

-- CreateIndex
CREATE INDEX "Deal_status_createdAt_idx" ON "Deal"("status", "createdAt");

-- CreateIndex
CREATE INDEX "DealShare_dealId_idx" ON "DealShare"("dealId");

-- CreateIndex
CREATE INDEX "DealShare_userId_idx" ON "DealShare"("userId");

-- CreateIndex
CREATE INDEX "CashboxEntry_occurredAt_idx" ON "CashboxEntry"("occurredAt");

-- CreateIndex
CREATE INDEX "CashboxEntry_createdById_idx" ON "CashboxEntry"("createdById");

-- CreateIndex
CREATE INDEX "CashboxEntry_dealId_idx" ON "CashboxEntry"("dealId");

-- CreateIndex
CREATE INDEX "CashboxEntry_shareId_idx" ON "CashboxEntry"("shareId");

-- CreateIndex
CREATE INDEX "FollowUp_customerId_done_dueAt_idx" ON "FollowUp"("customerId", "done", "dueAt");

-- CreateIndex
CREATE INDEX "FollowUp_customerId_dueAt_idx" ON "FollowUp"("customerId", "dueAt");

-- CreateIndex
CREATE INDEX "Task_assignedAgentId_idx" ON "Task"("assignedAgentId");

-- CreateIndex
CREATE INDEX "Note_userId_idx" ON "Note"("userId");

-- CreateIndex
CREATE INDEX "Notification_userId_read_createdAt_idx" ON "Notification"("userId", "read", "createdAt");

-- CreateIndex
CREATE INDEX "Activity_agentId_createdAt_idx" ON "Activity"("agentId", "createdAt");

-- CreateIndex
CREATE INDEX "Activity_customerId_createdAt_idx" ON "Activity"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "Activity_propertyId_createdAt_idx" ON "Activity"("propertyId", "createdAt");

-- CreateIndex
CREATE INDEX "MatchDismissal_customerId_idx" ON "MatchDismissal"("customerId");

-- CreateIndex
CREATE INDEX "MatchDismissal_propertyId_idx" ON "MatchDismissal"("propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchDismissal_customerId_propertyId_key" ON "MatchDismissal"("customerId", "propertyId");

-- CreateIndex
CREATE INDEX "PriceHistory_propertyId_createdAt_idx" ON "PriceHistory"("propertyId", "createdAt");

-- CreateIndex
CREATE INDEX "ApiErrorLog_createdAt_idx" ON "ApiErrorLog"("createdAt");

-- CreateIndex
CREATE INDEX "ApiErrorLog_route_createdAt_idx" ON "ApiErrorLog"("route", "createdAt");

-- CreateIndex
CREATE INDEX "RateLimitHit_windowStart_idx" ON "RateLimitHit"("windowStart");

-- CreateIndex
CREATE INDEX "BackupLog_createdAt_idx" ON "BackupLog"("createdAt");

-- CreateIndex
CREATE INDEX "BackupLog_kind_createdAt_idx" ON "BackupLog"("kind", "createdAt");

-- CreateIndex
CREATE INDEX "Contract_kind_createdAt_idx" ON "Contract"("kind", "createdAt");

-- CreateIndex
CREATE INDEX "Contract_kind_rentEndAt_idx" ON "Contract"("kind", "rentEndAt");

-- CreateIndex
CREATE INDEX "Contract_customerAId_idx" ON "Contract"("customerAId");

-- CreateIndex
CREATE INDEX "Contract_customerBId_idx" ON "Contract"("customerBId");

-- CreateIndex
CREATE INDEX "Contract_propertyId_idx" ON "Contract"("propertyId");

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_assignedAgentId_fkey" FOREIGN KEY ("assignedAgentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhonebookContact" ADD CONSTRAINT "PhonebookContact_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerTransfer" ADD CONSTRAINT "CustomerTransfer_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerTransfer" ADD CONSTRAINT "CustomerTransfer_fromAgentId_fkey" FOREIGN KEY ("fromAgentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerTransfer" ADD CONSTRAINT "CustomerTransfer_toAgentId_fkey" FOREIGN KEY ("toAgentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerTransfer" ADD CONSTRAINT "CustomerTransfer_byUserId_fkey" FOREIGN KEY ("byUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Leave" ADD CONSTRAINT "Leave_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearnedOfficeIp" ADD CONSTRAINT "LearnedOfficeIp_learnedFromUserId_fkey" FOREIGN KEY ("learnedFromUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_appraisedById_fkey" FOREIGN KEY ("appraisedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_listedById_fkey" FOREIGN KEY ("listedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyAccess" ADD CONSTRAINT "PropertyAccess_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyAccess" ADD CONSTRAINT "PropertyAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyAccess" ADD CONSTRAINT "PropertyAccess_grantedById_fkey" FOREIGN KEY ("grantedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Viewing" ADD CONSTRAINT "Viewing_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Viewing" ADD CONSTRAINT "Viewing_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Viewing" ADD CONSTRAINT "Viewing_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionCard" ADD CONSTRAINT "SessionCard_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionCard" ADD CONSTRAINT "SessionCard_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionCard" ADD CONSTRAINT "SessionCard_advisorId_fkey" FOREIGN KEY ("advisorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionCard" ADD CONSTRAINT "SessionCard_contractManagerId_fkey" FOREIGN KEY ("contractManagerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionCardCoAdvisor" ADD CONSTRAINT "SessionCardCoAdvisor_sessionCardId_fkey" FOREIGN KEY ("sessionCardId") REFERENCES "SessionCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionCardCoAdvisor" ADD CONSTRAINT "SessionCardCoAdvisor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealShare" ADD CONSTRAINT "DealShare_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealShare" ADD CONSTRAINT "DealShare_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashboxEntry" ADD CONSTRAINT "CashboxEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashboxEntry" ADD CONSTRAINT "CashboxEntry_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashboxEntry" ADD CONSTRAINT "CashboxEntry_shareId_fkey" FOREIGN KEY ("shareId") REFERENCES "DealShare"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUp" ADD CONSTRAINT "FollowUp_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_assignedAgentId_fkey" FOREIGN KEY ("assignedAgentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchDismissal" ADD CONSTRAINT "MatchDismissal_dismissedById_fkey" FOREIGN KEY ("dismissedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_customerAId_fkey" FOREIGN KEY ("customerAId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_customerBId_fkey" FOREIGN KEY ("customerBId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Partial unique indexes (manual SQL, formerly prisma/cashbox-unique-indexes.sql,
-- prisma/partial-unique-customer-phone.sql, prisma/partial-unique-phonebook-phone.sql).
-- At most one automatic cashbox entry per deal/share:
CREATE UNIQUE INDEX "CashboxEntry_dealId_in_unique" ON "CashboxEntry"("dealId") WHERE "type" = 'IN' AND "dealId" IS NOT NULL;
CREATE UNIQUE INDEX "CashboxEntry_shareId_out_unique" ON "CashboxEntry"("shareId") WHERE "type" = 'OUT' AND "shareId" IS NOT NULL;
-- One ACTIVE customer profile per (phone, type, agent); one ACTIVE owner per phone:
CREATE UNIQUE INDEX "Customer_phone_type_agent_active_idx" ON "Customer" (phone, type, "assignedAgentId") WHERE "deletedAt" IS NULL AND type <> 'OWNER';
CREATE UNIQUE INDEX "Customer_phone_owner_active_idx" ON "Customer" (phone) WHERE "deletedAt" IS NULL AND type = 'OWNER';
-- One ACTIVE phonebook contact per mobile number:
CREATE UNIQUE INDEX "PhonebookContact_phone_active_idx" ON "PhonebookContact" (phone) WHERE "deletedAt" IS NULL;

-- Live-schema exactness: Customer.tags is NOT NULL on the live database
-- (created by an older db push); Prisma list columns are nullable by
-- default, so set it explicitly to match live exactly.
ALTER TABLE "Customer" ALTER COLUMN "tags" SET NOT NULL;
