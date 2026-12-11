CREATE DATABASE IF NOT EXISTS mcc
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE mcc;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'farmer',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
);

CREATE TABLE IF NOT EXISTS farmers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  address VARCHAR(255) NOT NULL,
  registration_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_farmers_name (name),
  UNIQUE KEY uq_farmers_user_id (user_id),
  CONSTRAINT fk_farmers_user FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS milk_collections (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  farmer_id INT UNSIGNED NOT NULL,
  liters DECIMAL(10, 2) UNSIGNED NOT NULL,
  market_liters DECIMAL(10, 2) UNSIGNED NOT NULL DEFAULT 0,
  price_per_liter SMALLINT UNSIGNED NOT NULL DEFAULT 390,
  payment DECIMAL(12, 2) UNSIGNED NOT NULL,
  collected_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  KEY idx_collections_collected_at (collected_at),
  KEY idx_collections_farmer (farmer_id),
  CONSTRAINT fk_collections_farmer FOREIGN KEY (farmer_id) REFERENCES farmers (id),
  CONSTRAINT fk_collections_user FOREIGN KEY (created_by) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS farmer_monthly_payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  farmer_id INT UNSIGNED NOT NULL,
  payment_month DATE NOT NULL,
  liters DECIMAL(12, 2) UNSIGNED NOT NULL DEFAULT 0,
  amount DECIMAL(14, 2) UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('Pending', 'Paid') NOT NULL DEFAULT 'Pending',
  paid_at TIMESTAMP NULL DEFAULT NULL,
  paid_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_farmer_monthly_payment (farmer_id, payment_month),
  CONSTRAINT fk_monthly_payment_farmer FOREIGN KEY (farmer_id) REFERENCES farmers (id),
  CONSTRAINT fk_monthly_payment_user FOREIGN KEY (paid_by) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_user_id INT UNSIGNED NULL,
  actor_name VARCHAR(120) NOT NULL,
  action VARCHAR(20) NOT NULL,
  table_name VARCHAR(64) NOT NULL,
  record_id VARCHAR(64) NOT NULL,
  old_values JSON NULL,
  new_values JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_logs_created_at (created_at),
  KEY idx_audit_logs_actor (actor_user_id)
);