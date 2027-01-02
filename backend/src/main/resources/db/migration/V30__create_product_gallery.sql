CREATE TABLE IF NOT EXISTS product_gallery_folder (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(2000),
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    INDEX idx_product_gallery_folder_updated (updated_at, id)
);

CREATE TABLE IF NOT EXISTS product_gallery_photo (
    id BIGINT NOT NULL AUTO_INCREMENT,
    folder_id BIGINT NOT NULL,
    title VARCHAR(160) NOT NULL,
    description VARCHAR(2000),
    image_key VARCHAR(100) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    INDEX idx_product_gallery_photo_folder (folder_id, created_at, id),
    CONSTRAINT uk_product_gallery_photo_image_key UNIQUE (image_key),
    CONSTRAINT fk_product_gallery_photo_folder FOREIGN KEY (folder_id)
        REFERENCES product_gallery_folder (id) ON DELETE CASCADE
);
