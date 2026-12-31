ALTER TABLE campaigns ADD COLUMN generated_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE images ADD COLUMN generated_by TEXT;
CREATE TABLE campaign_image_choices (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  image_id TEXT PRIMARY KEY REFERENCES images(id) ON DELETE CASCADE
);
