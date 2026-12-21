-- A Swami's Guruswami is now the same in Profile and on the current Deeksha. Tag the linked Guruswami on every
-- active Deeksha that has no current tag: from the start date when the Deeksha never had a tag, else from today.
INSERT INTO "DeekshaGuruTag" ("id", "deekshaId", "guruUserId", "guruName", "fromDate", "createdAt")
SELECT gen_random_uuid(), d."id", l."guruId", COALESCE(NULLIF(gu."displayName", ''), 'Guruswami'),
       CASE WHEN EXISTS (SELECT 1 FROM "DeekshaGuruTag" t WHERE t."deekshaId" = d."id") THEN GREATEST(d."startDate", CURRENT_DATE) ELSE d."startDate" END,
       now()
FROM "DeekshaRecord" d
JOIN LATERAL (
  SELECT a."guruId" FROM "Association" a
  JOIN "User" u ON u."id" = a."guruId"
  JOIN "GuruProfile" gp ON gp."userId" = a."guruId"
  WHERE a."swamiId" = d."userId" AND a."status" = 'ACTIVE' AND u."status" = 'ACTIVE' AND gp."active"
  ORDER BY a."decidedAt" DESC NULLS LAST
  LIMIT 1
) l ON true
JOIN "User" gu ON gu."id" = l."guruId"
WHERE d."status" = 'ACTIVE'
  AND NOT EXISTS (SELECT 1 FROM "DeekshaGuruTag" t WHERE t."deekshaId" = d."id" AND t."toDate" IS NULL);
