ALTER TABLE "User" ADD COLUMN "canManageSgiDocuments" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "SgiRevision" (
  "id" TEXT PRIMARY KEY, "code" TEXT NOT NULL, "version" INTEGER NOT NULL CHECK ("version" >= 0),
  "title" TEXT NOT NULL, "author" TEXT NOT NULL, "approver" TEXT NOT NULL, "distribution" TEXT NOT NULL,
  "status" TEXT NOT NULL CHECK ("status" IN ('Em revisão','Aprovado','Reprovado')), "reviewedBy" TEXT, "reviewedAt" TIMESTAMP(3),
  "approvedOn" DATE NOT NULL, "dueOn" DATE NOT NULL CHECK ("dueOn" > "approvedOn"),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "createdBy" TEXT NOT NULL,
  "pdf" BYTEA NOT NULL, "pageCount" INTEGER NOT NULL CHECK ("pageCount" > 0)
);
CREATE UNIQUE INDEX "SgiRevision_code_version_key" ON "SgiRevision" ("code","version");
CREATE TABLE "SgiPage" (
  "revisionId" TEXT NOT NULL REFERENCES "SgiRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "number" INTEGER NOT NULL, "image" BYTEA NOT NULL,
  PRIMARY KEY ("revisionId", "number")
);
