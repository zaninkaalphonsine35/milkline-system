const express = require("express");
const mysql = require("mysql2/promise");
const dotenv = require("dotenv");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const cookie = require("cookie");
const fs = require("fs");
const path = require("path");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const app = express();
const port = process.env.PORT || 7000;
const cookieName = "mcc_session";
const sessionDuration = 8 * 60 * 60;
const dbName = process.env.DB_NAME || "mcc";
let pool;

function repairStaleDatabase() {
  const configuredDataDir = process.env.MYSQL_DATA_DIR || "C:\\xampp\\mysql\\data";
  const databaseDir = path.join(configuredDataDir, dbName);

  if (!fs.existsSync(databaseDir)) {
    return;
  }

  fs.rmSync(databaseDir, { recursive: true, force: true });
  console.warn(`Recovered stale database directory: ${databaseDir}`);
}

async function ensureDatabaseAndSchema() {
  const connectionConfig = {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME || "root",
    password: process.env.DB_PASSWORD || "",
    waitForConnections: true,
    connectionLimit: 1,
    dateStrings: true,
  };
  const connection = await mysql.createConnection(connectionConfig);

  try {
    const safeDbName = dbName.replace(/`/g, "``");
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${safeDbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await connection.changeUser({ database: dbName });

    const [tableRows] = await connection.query("SHOW TABLES");
    const existingTables = new Set(tableRows.map((row) => Object.values(row)[0]));

    const schemaDefinitions = [
      {
        name: "users",
        sql: `
          CREATE TABLE IF NOT EXISTS users (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            name VARCHAR(120) NOT NULL,
            email VARCHAR(190) NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            role VARCHAR(20) NOT NULL DEFAULT 'farmer',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_users_email (email)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `,
      },
      {
        name: "farmers",
        sql: `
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
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `,
      },
      {
        name: "milk_collections",
        sql: `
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
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `,
      },
      {
        name: "farmer_monthly_payments",
        sql: `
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
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `,
      },
    ];

    for (const table of schemaDefinitions) {
      if (existingTables.has(table.name)) continue;

      try {
        await connection.query(table.sql);
      } catch (error) {
        if (error && error.code !== "ER_TABLESPACE_EXISTS" && error.code !== "ER_DB_DROP_RMDIR") {
          throw error;
        }

        repairStaleDatabase();
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${safeDbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
        await connection.changeUser({ database: dbName });

        for (const replacement of schemaDefinitions) {
          await connection.query(replacement.sql);
        }
        return;
      }
    }
  } finally {
    await connection.end();
  }
}

pool = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME || "root",
    password: process.env.DB_PASSWORD || "",
});

app.use(cors({
  origin: true,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json({ limit: "20kb" }));

function setSessionCookie(res, token) {
  res.setHeader("Set-Cookie", cookie.serialize(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: sessionDuration,
    path: "/api",
  }));
}

function requireAuth(req, res, next) {
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ message: "The server session secret is not configured." });
  }

  const token = cookie.parse(req.headers.cookie || "")[cookieName];
  if (!token) return res.status(401).json({ message: "Please sign in to continue." });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch {
    return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  }
}

function issueSession(user, res) {
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ message: "The server session secret is not configured." });
  }

  const token = jwt.sign({ sub: user.id, email: user.email, farmerId: user.farmerId, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: sessionDuration,
  });
  setSessionCookie(res, token);
  return res.json({ user: { id: user.id, name: user.name, email: user.email, farmerId: user.farmerId, role: user.role } });
}

function requireFarmerAuth(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user.role !== "farmer") {
      return res.status(403).json({ message: "This route is only available to farmer accounts." });
    }
    if (!Number.isSafeInteger(Number(req.user.farmerId)) || Number(req.user.farmerId) < 1) {
      return res.status(403).json({ message: "This account is not linked to a farmer profile." });
    }
    return next();
  });
}

function requireAdminAuth(req, res, next) {
  return requireAuth(req, res, async () => {
    try {
      const [users] = await pool.execute("SELECT role FROM users WHERE id = ? LIMIT 1", [req.user.sub]);
      if (!users[0] || users[0].role !== "admin") {
        return res.status(403).json({ message: "Administrator access is required." });
      }
      return next();
    } catch (error) {
      console.error("Admin authorization failed:", error.message);
      return res.status(503).json({ message: "Administrator access could not be verified." });
    }
  });
}

function getMonthWindow(value) {
  const month = value || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const [year, monthNumber] = month.split("-").map(Number);
  const next = new Date(Date.UTC(year, monthNumber, 1));
  return {
    month,
    start: `${month}-01`,
    end: `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-01`,
  };
}

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    return res.json({ status: "ok" });
  } catch {
    return res.status(503).json({ message: "Database is unavailable." });
  }
});

app.post("/api/auth/register", async (req, res) => {
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ message: "The server session secret is not configured." });
  }

  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const phone = String(req.body.phone || "").trim();
  const address = String(req.body.address || "").trim();

  if (name.length < 2 || name.length > 120) {
    return res.status(400).json({ message: "Enter a name between 2 and 120 characters." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (password.length < 8 || password.length > 72) {
    return res.status(400).json({ message: "Use a password between 8 and 72 characters." });
  }
  if (!phone || phone.length > 40 || !address || address.length > 255) {
    return res.status(400).json({ message: "Enter a phone number and address for your farmer profile." });
  }

  let connection;
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [userResult] = await connection.execute(
      "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
      [name, email, passwordHash],
    );
    const [farmerResult] = await connection.execute(
      "INSERT INTO farmers (user_id, name, phone, address, registration_date) VALUES (?, ?, ?, ?, CURRENT_DATE())",
      [userResult.insertId, name, phone, address],
    );
    await connection.commit();
    return res.status(201).json({
      message: "Account created. Please sign in.",
      user: { id: userResult.insertId, name, email, farmerId: farmerResult.insertId, role: "farmer" },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "An account with that email already exists." });
    }
    console.error("Registration failed:", error.message);
    return res.status(500).json({ message: "Unable to create your account right now." });
  } finally {
    connection?.release();
  }
});

app.post("/api/auth/login", async (req, res) => {
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ message: "The server session secret is not configured." });
  }

  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!email || !password) return res.status(400).json({ message: "Enter your email and password." });

  try {
    const [users] = await pool.execute(
      `SELECT u.id, u.name, u.email, u.password_hash, u.role, f.id AS farmerId
       FROM users u
       LEFT JOIN farmers f ON f.user_id = u.id
       WHERE u.email = ? LIMIT 1`,
      [email],
    );
    const user = users[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }
    if (user.role === "farmer" && !user.farmerId) {
      return res.status(403).json({ message: "This account is not linked to a farmer profile. Register a farmer account to continue." });
    }
    return issueSession(user, res);
  } catch (error) {
    console.error("Sign in failed:", error.message);
    return res.status(500).json({ message: "Unable to sign in right now." });
  }
});

app.post("/api/auth/logout", (req, res) => {
  res.setHeader("Set-Cookie", cookie.serialize(cookieName, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/api",
  }));
  return res.status(204).end();
});

app.get("/api/farmers", requireFarmerAuth, async (req, res) => {
  try {
    const [farmers] = await pool.execute(
      "SELECT id, name, phone, address, registration_date AS registrationDate FROM farmers WHERE id = ?",
      [req.user.farmerId],
    );
    return res.json(farmers);
  } catch (error) {
    console.error("Farmer lookup failed:", error.message);
    return res.status(500).json({ message: "Unable to load farmer records." });
  }
});

app.get("/api/collections", requireFarmerAuth, async (req, res) => {
  try {
    const [records] = await pool.execute(
      `SELECT c.id, c.farmer_id AS farmerId, f.name AS farmerName, c.liters,
        c.price_per_liter AS pricePerLiter, c.payment, c.collected_at AS collectedAt
       FROM milk_collections c
       INNER JOIN farmers f ON f.id = c.farmer_id
      WHERE c.farmer_id = ?
      ORDER BY c.collected_at DESC`,
          [req.user.farmerId],
    );
    return res.json(records);
  } catch (error) {
    console.error("Collection lookup failed:", error.message);
    return res.status(500).json({ message: "Unable to load collection records." });
  }
});

app.post("/api/collections", requireFarmerAuth, async (req, res) => {
  const liters = Number(req.body.liters);
  const marketLiters = Number(req.body.marketLiters || 0);
  const deliveryDate = String(req.body.deliveryDate || "");
  const parsedDeliveryDate = new Date(`${deliveryDate}T00:00:00Z`);
  if (!Number.isFinite(liters) || liters <= 0 || liters > 10000) {
    return res.status(400).json({ message: "Enter a valid volume up to 10,000 liters." });
  }
  if (!Number.isFinite(marketLiters) || marketLiters < 0 || marketLiters > liters) {
    return res.status(400).json({ message: "Market liters must be zero or less than the delivered volume." });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)
    || Number.isNaN(parsedDeliveryDate.getTime())
    || parsedDeliveryDate.toISOString().slice(0, 10) !== deliveryDate
    || deliveryDate > new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ message: "Choose a valid delivery date that is not in the future." });
  }

  const roundedLiters = Math.round(liters * 100) / 100;
  const pricePerLiter = 390;
  const payment = Math.round(roundedLiters * pricePerLiter * 100) / 100;

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO milk_collections (farmer_id, liters, market_liters, price_per_liter, payment, collected_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user.farmerId, roundedLiters, Math.round(marketLiters * 100) / 100, pricePerLiter, payment, `${deliveryDate} 12:00:00`, req.user.sub],
    );
    await connection.execute(
      `UPDATE farmer_monthly_payments SET status = 'Pending', paid_at = NULL, paid_by = NULL
       WHERE farmer_id = ? AND payment_month = ?`,
      [req.user.farmerId, `${deliveryDate.slice(0, 7)}-01`],
    );
    await connection.commit();
    return res.status(201).json({
      id: result.insertId,
      farmerId: req.user.farmerId,
      liters: roundedLiters,
      marketLiters: Math.round(marketLiters * 100) / 100,
      collectedAt: `${deliveryDate} 12:00:00`,
      pricePerLiter,
      payment,
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({ message: "That farmer could not be found." });
    }
    console.error("Collection creation failed:", error.message);
    return res.status(500).json({ message: "Unable to save this collection." });
  } finally {
    connection?.release();
  }
});

app.get("/api/farmer/dashboard", requireFarmerAuth, async (req, res) => {
  try {
    const [[summary]] = await pool.execute(
      `SELECT f.name AS farmerName,
        COALESCE(all_time.total_liters, 0) AS totalLitersDelivered,
        COALESCE(today.daily_liters, 0) AS dailyMilkCollection,
        COALESCE(week.weekly_liters, 0) AS weeklyMilkCollection,
        COALESCE(monthly.monthly_liters, 0) AS monthlyMilkCollection,
        COALESCE(all_time.market_liters, 0) AS milkReachedMarket,
        390 AS pricePerLiter,
        COALESCE(all_time.total_payment, 0) AS totalAmountEarned,
        COALESCE(monthly.monthly_payment, 0) AS monthlyPayment,
        COALESCE(monthly_status.status, 'Pending') AS paymentStatus
       FROM farmers f
       LEFT JOIN (
         SELECT farmer_id, SUM(liters) AS total_liters, SUM(market_liters) AS market_liters,
           SUM(payment) AS total_payment
         FROM milk_collections WHERE farmer_id = ? GROUP BY farmer_id
       ) all_time ON all_time.farmer_id = f.id
       LEFT JOIN (
         SELECT farmer_id, SUM(liters) AS daily_liters
         FROM milk_collections
         WHERE farmer_id = ? AND collected_at >= CURRENT_DATE()
           AND collected_at < CURRENT_DATE() + INTERVAL 1 DAY
         GROUP BY farmer_id
       ) today ON today.farmer_id = f.id
       LEFT JOIN (
         SELECT farmer_id, SUM(liters) AS weekly_liters
         FROM milk_collections
         WHERE farmer_id = ? AND YEARWEEK(collected_at, 1) = YEARWEEK(CURRENT_DATE(), 1)
         GROUP BY farmer_id
       ) week ON week.farmer_id = f.id
       LEFT JOIN (
         SELECT farmer_id, SUM(liters) AS monthly_liters, SUM(payment) AS monthly_payment
         FROM milk_collections
         WHERE farmer_id = ?
           AND collected_at >= DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01')
           AND collected_at < DATE_FORMAT(CURRENT_DATE() + INTERVAL 1 MONTH, '%Y-%m-01')
         GROUP BY farmer_id
       ) monthly ON monthly.farmer_id = f.id
       LEFT JOIN farmer_monthly_payments monthly_status
         ON monthly_status.farmer_id = f.id
           AND monthly_status.payment_month = DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01')
       WHERE f.id = ?`,
      [req.user.farmerId, req.user.farmerId, req.user.farmerId, req.user.farmerId, req.user.farmerId],
    );
    if (!summary) return res.status(404).json({ message: "Farmer profile not found." });
    const [recentCollections] = await pool.execute(
      `SELECT c.id, c.liters, c.market_liters AS marketLiters,
        c.price_per_liter AS pricePerLiter, c.payment, c.collected_at AS collectedAt
       FROM milk_collections c
       WHERE c.farmer_id = ?
      ORDER BY c.collected_at DESC LIMIT 100`,
      [req.user.farmerId],
    );
    return res.json({ ...summary, recentCollections });
  } catch (error) {
    console.error("Dashboard lookup failed:", error.message);
    return res.status(500).json({ message: "Unable to load dashboard information." });
  }
});

app.get("/api/admin/dashboard", requireAdminAuth, async (req, res) => {
  const monthWindow = getMonthWindow(req.query.month);
  if (!monthWindow) return res.status(400).json({ message: "Choose a valid month in YYYY-MM format." });

  try {
    const [farmers] = await pool.execute(
      `SELECT f.id AS farmerId, f.name AS farmerName, u.email AS farmerEmail,
        COALESCE(monthly.daily_liters, 0) AS dailyLiters,
        COALESCE(monthly.monthly_liters, 0) AS monthlyLiters,
        390 AS pricePerLiter,
        COALESCE(monthly.monthly_payment, 0) AS amountOwed,
        COALESCE(payment.status, 'Pending') AS paymentStatus,
        payment.paid_at AS paidAt
       FROM farmers f
       INNER JOIN users u ON u.id = f.user_id
       LEFT JOIN (
         SELECT farmer_id,
           SUM(liters) AS monthly_liters,
           SUM(payment) AS monthly_payment,
           SUM(CASE WHEN DATE(collected_at) = CURRENT_DATE() THEN liters ELSE 0 END) AS daily_liters
         FROM milk_collections
         WHERE collected_at >= ? AND collected_at < ?
         GROUP BY farmer_id
       ) monthly ON monthly.farmer_id = f.id
       LEFT JOIN farmer_monthly_payments payment
         ON payment.farmer_id = f.id AND payment.payment_month = ?
       ORDER BY f.name`,
      [monthWindow.start, monthWindow.end, monthWindow.start],
    );
    const totals = farmers.reduce((result, farmer) => ({
      dailyLiters: result.dailyLiters + Number(farmer.dailyLiters),
      monthlyLiters: result.monthlyLiters + Number(farmer.monthlyLiters),
      amountOwed: result.amountOwed + Number(farmer.amountOwed),
    }), { dailyLiters: 0, monthlyLiters: 0, amountOwed: 0 });
    return res.json({ month: monthWindow.month, farmerCount: farmers.length, ...totals, farmers });
  } catch (error) {
    console.error("Admin dashboard lookup failed:", error.message);
    return res.status(500).json({ message: "Unable to load the administrator dashboard." });
  }
});

app.get("/api/admin/farmers/:farmerId/collections", requireAdminAuth, async (req, res) => {
  const farmerId = Number(req.params.farmerId);
  const monthWindow = req.query.month ? getMonthWindow(req.query.month) : null;
  if (!Number.isSafeInteger(farmerId) || farmerId < 1 || (req.query.month && !monthWindow)) {
    return res.status(400).json({ message: "Choose a valid farmer and optional month." });
  }

  try {
    const [records] = monthWindow
      ? await pool.execute(
        `SELECT id, liters, market_liters AS marketLiters, price_per_liter AS pricePerLiter,
          payment, collected_at AS collectedAt
         FROM milk_collections WHERE farmer_id = ? AND collected_at >= ? AND collected_at < ?
         ORDER BY collected_at DESC`,
        [farmerId, monthWindow.start, monthWindow.end],
      )
      : await pool.execute(
        `SELECT id, liters, market_liters AS marketLiters, price_per_liter AS pricePerLiter,
          payment, collected_at AS collectedAt
         FROM milk_collections WHERE farmer_id = ? ORDER BY collected_at DESC LIMIT 500`,
        [farmerId],
      );
    return res.json(records);
  } catch (error) {
    console.error("Admin farmer history lookup failed:", error.message);
    return res.status(500).json({ message: "Unable to load this farmer's delivery history." });
  }
});

app.put("/api/admin/payments/:farmerId/:month", requireAdminAuth, async (req, res) => {
  const farmerId = Number(req.params.farmerId);
  const monthWindow = getMonthWindow(req.params.month);
  if (!Number.isSafeInteger(farmerId) || farmerId < 1 || !monthWindow) {
    return res.status(400).json({ message: "Choose a valid farmer and month." });
  }

  try {
    const [[totals]] = await pool.execute(
      `SELECT COALESCE(SUM(liters), 0) AS liters, COALESCE(SUM(payment), 0) AS amount
       FROM milk_collections WHERE farmer_id = ? AND collected_at >= ? AND collected_at < ?`,
      [farmerId, monthWindow.start, monthWindow.end],
    );
    if (Number(totals.liters) <= 0) {
      return res.status(400).json({ message: "There are no deliveries to pay for in this month." });
    }
    await pool.execute(
      `INSERT INTO farmer_monthly_payments
        (farmer_id, payment_month, liters, amount, status, paid_at, paid_by)
       VALUES (?, ?, ?, ?, 'Paid', CURRENT_TIMESTAMP, ?)
       ON DUPLICATE KEY UPDATE liters = VALUES(liters), amount = VALUES(amount),
         status = 'Paid', paid_at = CURRENT_TIMESTAMP, paid_by = VALUES(paid_by)`,
      [farmerId, monthWindow.start, totals.liters, totals.amount, req.user.sub],
    );
    return res.json({ farmerId, month: monthWindow.month, liters: totals.liters, amount: totals.amount, paymentStatus: "Paid" });
  } catch (error) {
    if (error.code === "ER_NO_REFERENCED_ROW_2") return res.status(404).json({ message: "Farmer not found." });
    console.error("Payment status update failed:", error.message);
    return res.status(500).json({ message: "Unable to update payment status." });
  }
});

async function migrateFarmerDashboard() {
  try {
    const [tables] = await pool.execute(
      "SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'farmers' LIMIT 1",
    );
    const farmersTableExists = tables.length > 0;
    const [usersTable] = await pool.execute(
      "SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' LIMIT 1",
    );
    const usersTableExists = usersTable.length > 0;

    if (!farmersTableExists || !usersTableExists) {
      return;
    }

    const [farmerColumns] = await pool.execute(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'farmers' AND COLUMN_NAME = 'user_id'",
    );
    if (!farmerColumns.length) await pool.query("ALTER TABLE farmers ADD COLUMN user_id INT UNSIGNED NULL");

    try {
      const [farmerIndexes] = await pool.query("SHOW INDEX FROM farmers");
      if (!farmerIndexes.some((index) => index.Key_name === "uq_farmers_user_id")) {
        await pool.query("ALTER TABLE farmers ADD UNIQUE KEY uq_farmers_user_id (user_id)");
      }
    } catch (error) {
      if (error.code !== "ER_NO_SUCH_TABLE") throw error;
      return;
    }

    const [farmerForeignKeys] = await pool.execute(
      `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'farmers' AND COLUMN_NAME = 'user_id'
         AND REFERENCED_TABLE_NAME = 'users'`,
    );
    if (!farmerForeignKeys.length) {
      await pool.query("ALTER TABLE farmers ADD CONSTRAINT fk_farmers_user FOREIGN KEY (user_id) REFERENCES users (id)");
    }

    const [collectionColumns] = await pool.execute(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'milk_collections' AND COLUMN_NAME = 'market_liters'",
    );
    if (!collectionColumns.length) {
      await pool.query("ALTER TABLE milk_collections ADD COLUMN market_liters DECIMAL(10, 2) UNSIGNED NOT NULL DEFAULT 0 AFTER liters");
    }

    const [userColumns] = await pool.execute(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'",
    );
    if (!userColumns.length) await pool.query("ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'farmer' AFTER password_hash");

    await pool.query(
      `CREATE TABLE IF NOT EXISTS farmer_monthly_payments (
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
      )`,
    );

    if (process.env.ADMIN_EMAIL) {
      const adminEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
      await pool.execute("UPDATE users SET role = CASE WHEN email = ? THEN 'admin' ELSE 'farmer' END", [adminEmail]);
    }
  } catch (error) {
    const isMissingTable = error?.code === "ER_NO_SUCH_TABLE" || /doesn't exist in engine/i.test(String(error?.message || ""));
    if (isMissingTable) {
      return;
    }
    console.error("Migration check failed:", error.message);
  }
}

async function startServer() {
  try {
    await ensureDatabaseAndSchema();
    pool = mysql.createPool({
      host: process.env.DB_HOST || "localhost",
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USERNAME || "root",
      password: process.env.DB_PASSWORD || "",
      database: dbName,
      waitForConnections: true,
      connectionLimit: 10,
      dateStrings: true,
    });
    await migrateFarmerDashboard();
    app.listen(port, () => {
      console.log(`Milk Collection Center API listening on port ${port}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    if (error && error.stack) console.error(error.stack);
    process.exit(1);
  }
}

startServer();