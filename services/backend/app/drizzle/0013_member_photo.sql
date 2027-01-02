ALTER TABLE "member" ADD COLUMN "photo_file_id" uuid;--> statement-breakpoint

-- By hand: Drizzle wrote a key on "photo_file_id" alone, which allows another company's file.
ALTER TABLE "member" ADD CONSTRAINT "member_photo_fk"
  FOREIGN KEY ("organization_id", "photo_file_id") REFERENCES "files"("company_id", "id");
