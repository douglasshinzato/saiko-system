-- Une as categorias que diferem só por maiúsculas, acentos ou espaços.
-- Fica a grafia mais usada; no empate, a do produto mais antigo.
WITH "cleaned" AS (
  SELECT "id", "createdAt", btrim(regexp_replace("category", '\s+', ' ', 'g')) AS "spelling"
  FROM "Product"
),
"keyed" AS (
  SELECT *, lower(regexp_replace(normalize("spelling", NFD), '[\u0300-\u036f]', '', 'g')) AS "key"
  FROM "cleaned"
),
"chosen" AS (
  SELECT DISTINCT ON ("key") "key", "spelling"
  FROM "keyed"
  GROUP BY "key", "spelling"
  ORDER BY "key", count(*) DESC, min("createdAt"), "spelling"
)
UPDATE "Product"
SET "category" = "chosen"."spelling"
FROM "keyed"
JOIN "chosen" USING ("key")
WHERE "Product"."id" = "keyed"."id" AND "Product"."category" <> "chosen"."spelling";
