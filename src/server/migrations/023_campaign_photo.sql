ALTER TABLE campaigns ADD COLUMN photo_image_id TEXT REFERENCES images(id);
