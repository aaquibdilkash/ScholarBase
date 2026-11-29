-- Normalize the content ownership keys used by notification/activity cleanup.
-- targetId/entityId remain route-ready display keys; these columns are indexed
-- ownership keys so deleting a parent does not enumerate every child id.
ALTER TABLE "Notification"
  ADD COLUMN "contentId" TEXT,
  ADD COLUMN "contentParentId" TEXT,
  ADD COLUMN "contentRootId" TEXT;

ALTER TABLE "UserActivity"
  ADD COLUMN "hiddenByParent" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "hiddenByRoot" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "contentId" TEXT,
  ADD COLUMN "contentParentId" TEXT,
  ADD COLUMN "contentRootId" TEXT;

-- Backfill notification ownership from the existing route-ready target id:
--   article-id
--   supervisor-id/recommendation-id
--   parent-target-id::comment::comment-id
UPDATE "Notification"
SET
  "contentRootId" = NULLIF(split_part(split_part(COALESCE("targetId", ''), '::comment::', 1), '/', 1), ''),
  "contentParentId" = CASE
    WHEN "targetId" LIKE '%::comment::%'
      THEN COALESCE(
        NULLIF(split_part(split_part(COALESCE("targetId", ''), '::comment::', 1), '/', 2), ''),
        NULLIF(split_part(COALESCE("targetId", ''), '::comment::', 1), '')
      )
    ELSE NULLIF(split_part(split_part(COALESCE("targetId", ''), '::comment::', 1), '/', 2), '')
  END,
  "contentId" = CASE
    WHEN "targetId" LIKE '%::comment::%'
      THEN NULLIF(split_part("targetId", '::comment::', 2), '')
    ELSE COALESCE(
      NULLIF(split_part(split_part(COALESCE("targetId", ''), '::comment::', 1), '/', 2), ''),
      NULLIF(split_part(COALESCE("targetId", ''), '::comment::', 1), '')
    )
  END;

-- For activity, parentEntityId is the route-ready parent for comments.
-- entityChildId is authoritative when present; older rows fall back to the
-- existing entityId conventions.
UPDATE "UserActivity"
SET
  "contentRootId" = NULLIF(
    split_part(COALESCE(NULLIF("parentEntityId", ''), "entityId"), '/', 1),
    ''
  ),
  "contentParentId" = CASE
    WHEN NULLIF("parentEntityId", '') IS NOT NULL
      THEN COALESCE(
        NULLIF(split_part("parentEntityId", '/', 2), ''),
        "parentEntityId"
      )
    WHEN "entityId" LIKE '%/%'
      THEN NULLIF(split_part("entityId", '/', 1), '')
    ELSE NULL
  END,
  "contentId" = CASE
    WHEN NULLIF("entityChildId", '') IS NOT NULL
      THEN "entityChildId"
    WHEN NULLIF("parentEntityId", '') IS NOT NULL
      THEN "entityId"
    ELSE COALESCE(
      NULLIF(split_part("entityId", '/', 2), ''),
      NULLIF("entityId", '')
    )
  END;

CREATE INDEX "Notification_contentId_idx"
  ON "Notification" ("contentId");

CREATE INDEX "Notification_contentParentId_idx"
  ON "Notification" ("contentParentId");

CREATE INDEX "Notification_contentRootId_idx"
  ON "Notification" ("contentRootId");

CREATE INDEX "UserActivity_contentId_idx"
  ON "UserActivity" ("contentId");

CREATE INDEX "UserActivity_contentParentId_idx"
  ON "UserActivity" ("contentParentId");

CREATE INDEX "UserActivity_contentRootId_hiddenByContent_hiddenByParent_hiddenByRoot_idx"
  ON "UserActivity" ("contentRootId", "hiddenByContent", "hiddenByParent", "hiddenByRoot");

CREATE INDEX "UserActivity_userId_hiddenByContent_hiddenByParent_hiddenByRoot_hiddenByComment_createdAt_idx"
  ON "UserActivity" ("userId", "hiddenByContent", "hiddenByParent", "hiddenByRoot", "hiddenByComment", "createdAt" DESC);

-- Keep the keys correct for every existing and future writer, including
-- QStash fan-out inserts and legacy action paths that write activity directly.
CREATE OR REPLACE FUNCTION scholarbase_set_content_cleanup_keys()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  base_target TEXT;
BEGIN
  IF TG_TABLE_NAME = 'Notification' THEN
    base_target := split_part(COALESCE(NEW."targetId", ''), '::comment::', 1);
    NEW."contentRootId" := NULLIF(split_part(base_target, '/', 1), '');
    IF COALESCE(NEW."targetId", '') LIKE '%::comment::%' THEN
      NEW."contentParentId" := COALESCE(
        NULLIF(split_part(base_target, '/', 2), ''),
        NULLIF(base_target, '')
      );
    ELSE
      NEW."contentParentId" := NULLIF(split_part(base_target, '/', 2), '');
    END IF;
    IF COALESCE(NEW."targetId", '') LIKE '%::comment::%' THEN
      NEW."contentId" := NULLIF(split_part(NEW."targetId", '::comment::', 2), '');
    ELSE
      NEW."contentId" := COALESCE(
        NULLIF(split_part(base_target, '/', 2), ''),
        NULLIF(base_target, '')
      );
    END IF;
  ELSE
    base_target := COALESCE(NULLIF(NEW."parentEntityId", ''), NEW."entityId");
    NEW."contentRootId" := NULLIF(split_part(base_target, '/', 1), '');
    IF NULLIF(NEW."parentEntityId", '') IS NOT NULL THEN
      NEW."contentParentId" := COALESCE(
        NULLIF(split_part(NEW."parentEntityId", '/', 2), ''),
        NEW."parentEntityId"
      );
    ELSIF NEW."entityId" LIKE '%/%' THEN
      NEW."contentParentId" := NULLIF(split_part(NEW."entityId", '/', 1), '');
    ELSE
      NEW."contentParentId" := NULL;
    END IF;
    IF NULLIF(NEW."entityChildId", '') IS NOT NULL THEN
      NEW."contentId" := NEW."entityChildId";
    ELSIF NULLIF(NEW."parentEntityId", '') IS NOT NULL THEN
      NEW."contentId" := NEW."entityId";
    ELSE
      NEW."contentId" := COALESCE(
        NULLIF(split_part(NEW."entityId", '/', 2), ''),
        NULLIF(NEW."entityId", '')
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Notification_content_cleanup_keys_trg"
BEFORE INSERT OR UPDATE OF "targetId"
ON "Notification"
FOR EACH ROW
EXECUTE FUNCTION scholarbase_set_content_cleanup_keys();

CREATE TRIGGER "UserActivity_content_cleanup_keys_trg"
BEFORE INSERT OR UPDATE OF "entityId", "parentEntityId", "entityChildId"
ON "UserActivity"
FOR EACH ROW
EXECUTE FUNCTION scholarbase_set_content_cleanup_keys();
