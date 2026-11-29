/*
  Warnings:

  - You are about to drop the `Test` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "device_type" AS ENUM ('DESKTOP', 'MOBILE', 'TABLET', 'BOT', 'OTHER');

-- DropTable
DROP TABLE "Test";

-- CreateTable
CREATE TABLE "Link" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "long_url" TEXT NOT NULL,
    "is_custom_alias" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "expires_at" TIMESTAMPTZ,
    "click_count" INTEGER NOT NULL DEFAULT 0,
    "last_clicked_at" TIMESTAMPTZ,
    "manage_token_hash" VARCHAR(64) NOT NULL,
    "owner_id" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Click" (
    "id" TEXT NOT NULL,
    "link_id" TEXT NOT NULL,
    "clicked_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "country" CHAR(2),
    "device_type" "device_type" NOT NULL DEFAULT 'OTHER',
    "browser" VARCHAR(50),
    "os" VARCHAR(50),
    "referrer_domain" VARCHAR(255),
    "visitor_hash" CHAR(64) NOT NULL,
    "is_bot" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Click_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Link_code_key" ON "Link"("code");

-- CreateIndex
CREATE INDEX "Link_owner_id_idx" ON "Link"("owner_id");

-- CreateIndex
CREATE INDEX "Click_link_id_clicked_at_idx" ON "Click"("link_id", "clicked_at");

-- AddForeignKey
ALTER TABLE "Click" ADD CONSTRAINT "Click_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "Link"("id") ON DELETE CASCADE ON UPDATE CASCADE;
