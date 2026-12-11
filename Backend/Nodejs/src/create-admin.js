const mysql = require("mysql2/promise");
const dotenv = require("dotenv");
const bcrypt = require("bcrypt");
const path = require("path");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
      reject(new Error("Run this command in an interactive terminal so the password can be entered securely."));
      return;
    }

    const wasRaw = process.stdin.isRaw;
    let value = "";
    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    function cleanup(onData) {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(wasRaw);
      process.stdin.pause();
    }
    process.stdin.on("data", function onData(buffer) {
      for (const character of buffer.toString("utf8")) {
        if (character === "\u0003") {
          cleanup(onData);
          reject(new Error("Administrator setup cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          cleanup(onData);
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (character === "\u007f" || character === "\b") {
          value = value.slice(0, -1);
        } else if (character >= " ") {
          value += character;
        }
      }
    });
  });
}

async function main() {
  const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) {
    throw new Error("Set ADMIN_EMAIL to the intended administrator email in Backend/Nodejs/.env first.");
  }

  const password = await readHidden("Create administrator password (8-72 characters): ");
  if (password.length < 8 || password.length > 72) {
    throw new Error("Use a password between 8 and 72 characters.");
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "mcc",
  });
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    await connection.execute(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, 'admin')
       ON DUPLICATE KEY UPDATE name = VALUES(name),
         password_hash = VALUES(password_hash), role = 'admin'`,
      ["MUKANIYOSENGA Donathile", email, passwordHash],
    );
    console.log("Administrator account created or updated. Sign in with the configured email and new password.");
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(`Administrator setup failed: ${error.message}`);
  process.exitCode = 1;
});
