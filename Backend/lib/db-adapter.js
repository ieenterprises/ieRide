const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { getBackendMode, getDataDir } = require("./backend-config");

let pgPool = null;
let pgSchemaInitialized = false;

function shouldUsePgSsl(connectionString) {
  if (process.env.PG_SSL === "false" || process.env.NODE_ENV === "development") {
    return false;
  }
  if (process.env.PG_SSL === "true") {
    return { rejectUnauthorized: false };
  }
  const url = String(connectionString || "");
  if (!url || url.includes("localhost") || url.includes("127.0.0.1")) {
    return false;
  }
  if (/sslmode=(require|verify-ca|verify-full)/i.test(url)) {
    return { rejectUnauthorized: false };
  }
  try {
    const parsed = new URL(url);
    // Render/Docker internal hostnames (e.g. dpg-xxxx-a or postgres) have no dots and do not use SSL
    if (!parsed.hostname.includes(".")) {
      return false;
    }
  } catch {
    return false;
  }
  return { rejectUnauthorized: false };
}

function getPgPool(forceNoSsl = false) {
  if (!pgPool || forceNoSsl) {
    const { Pool } = require("pg");
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: forceNoSsl ? false : shouldUsePgSsl(process.env.DATABASE_URL),
    });
  }
  return pgPool;
}

async function ensurePgSchema() {
  if (pgSchemaInitialized) return;
  const schemaPath = path.join(__dirname, "..", "schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");
  try {
    await getPgPool().query(sql);
  } catch (err) {
    if (/does not support SSL/i.test(err?.message || "")) {
      pgPool = null;
      await getPgPool(true).query(sql);
    } else {
      throw err;
    }
  }
  pgSchemaInitialized = true;
}

function getLocalDbDir() {
  const dir = path.join(getDataDir(), "db");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function readLocalCollection(name) {
  const file = path.join(getLocalDbDir(), `${name}.json`);
  if (!fs.existsSync(file)) return [];
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return [];
  }
}

function writeLocalCollection(name, records) {
  const file = path.join(getLocalDbDir(), `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(records, null, 2), "utf8");
}

function getNestedValue(obj, dotPath) {
  return dotPath.split(".").reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function matchesQuery(record, query = {}) {
  for (const [key, expected] of Object.entries(query)) {
    if (key === "location" && expected && expected.$geoWithin?.$centerSphere) {
      const [[lng, ltd], radiusRad] = expected.$geoWithin.$centerSphere;
      const coords = record?.location?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return false;
      const distKm = haversineKm(ltd, lng, coords[1], coords[0]);
      if (distKm > radiusRad * 6371) return false;
      continue;
    }

    const actual = key.includes(".") ? getNestedValue(record, key) : record[key];
    if (expected && typeof expected === "object" && !Array.isArray(expected)) {
      if ("$in" in expected && Array.isArray(expected.$in)) {
        if (!expected.$in.includes(actual)) return false;
        continue;
      }
    }
    if (String(actual) !== String(expected)) {
      return false;
    }
  }
  return true;
}

function pgTableName(collection) {
  if (collection === "walletTransactions") return "wallet_transactions";
  if (collection === "payoutRequests") return "payout_requests";
  return collection;
}

function rowToDoc(collection, row) {
  if (!row) return null;
  switch (collection) {
    case "users":
      return {
        _id: row.id,
        fullname: { firstname: row.firstname, lastname: row.lastname || "" },
        email: row.email,
        password: row.password,
        phone: row.phone,
        socketId: row.socket_id,
        emailVerified: Boolean(row.email_verified),
        rides: Array.isArray(row.rides) ? row.rides : [],
        role: row.role || "user",
        profileImage: row.profile_image || "",
        idType: row.id_type || "",
        idNumber: row.id_number || "",
        idDocument: row.id_document || null,
        kycStatus: row.kyc_status || "unverified",
        suspended: Boolean(row.suspended),
        suspensionInfo: row.suspension_info || null,
        country: row.country || "",
        currency: row.currency || "USD",
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    case "captains":
      return {
        _id: row.id,
        fullname: { firstname: row.firstname, lastname: row.lastname || "" },
        email: row.email,
        password: row.password,
        phone: row.phone,
        socketId: row.socket_id,
        rides: Array.isArray(row.rides) ? row.rides : [],
        status: row.status,
        vehicle: row.vehicle || {},
        location: row.location || { type: "Point", coordinates: [0, 0] },
        emailVerified: Boolean(row.email_verified),
        walletBalance: row.wallet_balance != null ? Number(row.wallet_balance) : 0,
        walletCurrency: row.wallet_currency || "NGN",
        debtLimit: row.debt_limit != null ? Number(row.debt_limit) : undefined,
        ratingAvg: row.rating_avg != null ? Number(row.rating_avg) : 5,
        ratingCount: row.rating_count != null ? Number(row.rating_count) : 0,
        role: row.role || "captain",
        profileImage: row.profile_image || "",
        idType: row.id_type || "",
        idNumber: row.id_number || "",
        idDocument: row.id_document || null,
        vehicleDocuments: Array.isArray(row.vehicle_documents) ? row.vehicle_documents : [],
        kycStatus: row.kyc_status || "unverified",
        suspended: Boolean(row.suspended),
        suspensionInfo: row.suspension_info || null,
        country: row.country || "",
        currency: row.currency || row.wallet_currency || "USD",
        bankDetails: row.bank_details || null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    case "rides":
      return {
        _id: row.id,
        user: row.user_id,
        captain: row.captain_id,
        pickup: row.pickup,
        destination: row.destination,
        fare: Number(row.fare),
        recommendedFare: row.recommended_fare != null ? Number(row.recommended_fare) : undefined,
        paymentMethod: row.payment_method || "Cash",
        pickupLat: row.pickup_lat != null ? Number(row.pickup_lat) : null,
        pickupLng: row.pickup_lng != null ? Number(row.pickup_lng) : null,
        bookingFor: row.booking_for || "self",
        passengerName: row.passenger_name || "",
        passengerPhone: row.passenger_phone || "",
        currency: row.currency || {},
        bids: Array.isArray(row.bids) ? row.bids : [],
        vehicle: row.vehicle,
        status: row.status,
        duration: row.duration != null ? Number(row.duration) : undefined,
        distance: row.distance != null ? Number(row.distance) : undefined,
        paymentID: row.payment_id,
        orderId: row.order_id,
        signature: row.signature,
        otp: row.otp,
        messages: Array.isArray(row.messages) ? row.messages : [],
        baseFare: row.base_fare != null ? Number(row.base_fare) : undefined,
        bookingFee: row.booking_fee != null ? Number(row.booking_fee) : undefined,
        platformFee: row.platform_fee != null ? Number(row.platform_fee) : undefined,
        driverNet: row.driver_net != null ? Number(row.driver_net) : undefined,
        paymentStatus: row.payment_status || "pending",
        rating: row.rating != null ? Number(row.rating) : undefined,
        review: row.review || "",
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    case "walletTransactions":
      return {
        _id: row.id,
        captain: row.captain_id,
        ride: row.ride_id || undefined,
        type: row.type,
        amount: Number(row.amount),
        currency: row.currency || "NGN",
        balanceAfter: Number(row.balance_after),
        description: row.description || "",
        gatewayRef: row.gateway_ref || "",
        status: row.status || "completed",
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    case "payoutRequests":
      return {
        _id: row.id,
        captain: row.captain_id,
        amount: Number(row.amount),
        currency: row.currency || "NGN",
        bankDetails: row.bank_details || {},
        status: row.status || "pending",
        gatewayRef: row.gateway_ref || "",
        walletTxId: row.wallet_tx_id || "",
        note: row.note || "",
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    case "blacklisted_tokens":
      return { _id: row.id, token: row.token, createdAt: row.created_at };
    default:
      return { _id: row.id, ...(row.payload || {}), createdAt: row.created_at };
  }
}

async function pgGetAll(collection) {
  await ensurePgSchema();
  const pool = getPgPool();
  const { rows } = await pool.query(`SELECT * FROM ${pgTableName(collection)}`);
  return rows.map((r) => rowToDoc(collection, r));
}

async function pgInsert(collection, doc) {
  await ensurePgSchema();
  const pool = getPgPool();
  const now = new Date();
  const id = doc._id || crypto.randomUUID();
  const full = { ...doc, _id: id, createdAt: doc.createdAt || now, updatedAt: now };

  if (collection === "users") {
    await pool.query(
      `INSERT INTO users (id, firstname, lastname, email, password, phone, socket_id, email_verified, rides, role, profile_image, id_type, id_number, id_document, kyc_status, country, currency, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
      [
        id,
        full.fullname?.firstname || "",
        full.fullname?.lastname || "",
        full.email,
        full.password,
        full.phone || null,
        full.socketId || null,
        Boolean(full.emailVerified),
        JSON.stringify(full.rides || []),
        full.role || "user",
        full.profileImage || "",
        full.idType || "",
        full.idNumber || "",
        full.idDocument ? JSON.stringify(full.idDocument) : null,
        full.kycStatus || "unverified",
        full.country || "",
        full.currency || "USD",
        full.createdAt,
        full.updatedAt,
      ]
    );
  } else if (collection === "captains") {
    await pool.query(
      `INSERT INTO captains (id, firstname, lastname, email, password, phone, socket_id, rides, status, vehicle, location, email_verified, wallet_balance, wallet_currency, debt_limit, rating_avg, rating_count, role, profile_image, id_type, id_number, id_document, vehicle_documents, kyc_status, country, currency, bank_details, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29)`,
      [
        id,
        full.fullname?.firstname || "",
        full.fullname?.lastname || "",
        full.email,
        full.password,
        full.phone || null,
        full.socketId || null,
        JSON.stringify(full.rides || []),
        full.status || "inactive",
        JSON.stringify(full.vehicle || {}),
        JSON.stringify(full.location || { type: "Point", coordinates: [0, 0] }),
        Boolean(full.emailVerified),
        Number(full.walletBalance ?? 0),
        full.walletCurrency || full.currency || "NGN",
        full.debtLimit != null ? Number(full.debtLimit) : null,
        Number(full.ratingAvg ?? 5),
        Number(full.ratingCount ?? 0),
        full.role || "captain",
        full.profileImage || "",
        full.idType || "",
        full.idNumber || "",
        full.idDocument ? JSON.stringify(full.idDocument) : null,
        JSON.stringify(full.vehicleDocuments || []),
        full.kycStatus || "unverified",
        full.country || "",
        full.currency || full.walletCurrency || "NGN",
        full.bankDetails ? JSON.stringify(full.bankDetails) : null,
        full.createdAt,
        full.updatedAt,
      ]
    );
  } else if (collection === "rides") {
    await pool.query(
      `INSERT INTO rides (id, user_id, captain_id, pickup, destination, fare, recommended_fare, payment_method, pickup_lat, pickup_lng, booking_for, passenger_name, passenger_phone, currency, bids, vehicle, status, duration, distance, payment_id, order_id, signature, otp, messages, base_fare, booking_fee, platform_fee, driver_net, payment_status, rating, review, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33)`,
      [
        id,
        String(full.user),
        full.captain ? String(full.captain) : null,
        full.pickup,
        full.destination,
        full.fare,
        full.recommendedFare ?? null,
        full.paymentMethod || "Cash",
        full.pickupLat ?? null,
        full.pickupLng ?? null,
        full.bookingFor || "self",
        full.passengerName || "",
        full.passengerPhone || "",
        JSON.stringify(full.currency || {}),
        JSON.stringify(full.bids || []),
        full.vehicle,
        full.status || "pending",
        full.duration ?? null,
        full.distance ?? null,
        full.paymentID || null,
        full.orderId || null,
        full.signature || null,
        full.otp,
        JSON.stringify(full.messages || []),
        full.baseFare ?? null,
        full.bookingFee ?? null,
        full.platformFee ?? null,
        full.driverNet ?? null,
        full.paymentStatus || "pending",
        full.rating ?? null,
        full.review || "",
        full.createdAt,
        full.updatedAt,
      ]
    );
  } else if (collection === "walletTransactions") {
    await pool.query(
      `INSERT INTO wallet_transactions (id, captain_id, ride_id, type, amount, currency, balance_after, description, gateway_ref, status, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        id,
        String(full.captain),
        full.ride ? String(full.ride) : null,
        full.type,
        Number(full.amount),
        full.currency || "NGN",
        Number(full.balanceAfter),
        full.description || "",
        full.gatewayRef || "",
        full.status || "completed",
        full.createdAt,
        full.updatedAt,
      ]
    );
  } else if (collection === "payoutRequests") {
    await pool.query(
      `INSERT INTO payout_requests (id, captain_id, amount, currency, bank_details, status, gateway_ref, wallet_tx_id, note, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        id,
        String(full.captain),
        Number(full.amount),
        full.currency || "NGN",
        JSON.stringify(full.bankDetails || {}),
        full.status || "pending",
        full.gatewayRef || "",
        full.walletTxId || "",
        full.note || "",
        full.createdAt,
        full.updatedAt,
      ]
    );
  } else if (collection === "blacklisted_tokens") {
    await pool.query(
      `INSERT INTO blacklisted_tokens (id, token, created_at) VALUES ($1,$2,$3) ON CONFLICT (token) DO NOTHING`,
      [id, full.token, full.createdAt]
    );
  } else {
    await pool.query(
      `INSERT INTO ${collection} (id, payload, created_at) VALUES ($1,$2,$3)`,
      [id, JSON.stringify(doc), full.createdAt]
    );
  }
  return full;
}

async function pgUpdateById(collection, id, updated) {
  await ensurePgSchema();
  const pool = getPgPool();
  const now = new Date();
  if (collection === "users") {
    await pool.query(
      `UPDATE users SET firstname=$2, lastname=$3, email=$4, password=$5, phone=$6, socket_id=$7, email_verified=$8, rides=$9, role=$10, profile_image=$11, id_type=$12, id_number=$13, id_document=$14, kyc_status=$15, suspended=$16, suspension_info=$17, country=$18, currency=$19, updated_at=$20 WHERE id=$1`,
      [
        id,
        updated.fullname?.firstname || "",
        updated.fullname?.lastname || "",
        updated.email,
        updated.password,
        updated.phone || null,
        updated.socketId || null,
        Boolean(updated.emailVerified),
        JSON.stringify(updated.rides || []),
        updated.role || "user",
        updated.profileImage || "",
        updated.idType || "",
        updated.idNumber || "",
        updated.idDocument ? JSON.stringify(updated.idDocument) : null,
        updated.kycStatus || "unverified",
        Boolean(updated.suspended),
        updated.suspensionInfo ? JSON.stringify(updated.suspensionInfo) : null,
        updated.country || "",
        updated.currency || "USD",
        now,
      ]
    );
  } else if (collection === "captains") {
    await pool.query(
      `UPDATE captains SET firstname=$2, lastname=$3, email=$4, password=$5, phone=$6, socket_id=$7, rides=$8, status=$9, vehicle=$10, location=$11, email_verified=$12, wallet_balance=$13, wallet_currency=$14, debt_limit=$15, rating_avg=$16, rating_count=$17, role=$18, profile_image=$19, id_type=$20, id_number=$21, id_document=$22, vehicle_documents=$23, kyc_status=$24, suspended=$25, suspension_info=$26, country=$27, currency=$28, bank_details=$29, updated_at=$30 WHERE id=$1`,
      [
        id,
        updated.fullname?.firstname || "",
        updated.fullname?.lastname || "",
        updated.email,
        updated.password,
        updated.phone || null,
        updated.socketId || null,
        JSON.stringify(updated.rides || []),
        updated.status || "inactive",
        JSON.stringify(updated.vehicle || {}),
        JSON.stringify(updated.location || { type: "Point", coordinates: [0, 0] }),
        Boolean(updated.emailVerified),
        Number(updated.walletBalance ?? 0),
        updated.walletCurrency || "NGN",
        updated.debtLimit != null ? Number(updated.debtLimit) : null,
        Number(updated.ratingAvg ?? 5),
        Number(updated.ratingCount ?? 0),
        updated.role || "captain",
        updated.profileImage || "",
        updated.idType || "",
        updated.idNumber || "",
        updated.idDocument ? JSON.stringify(updated.idDocument) : null,
        JSON.stringify(updated.vehicleDocuments || []),
        updated.kycStatus || "unverified",
        Boolean(updated.suspended),
        updated.suspensionInfo ? JSON.stringify(updated.suspensionInfo) : null,
        updated.country || "",
        updated.currency || updated.walletCurrency || "NGN",
        updated.bankDetails ? JSON.stringify(updated.bankDetails) : null,
        now,
      ]
    );
  } else if (collection === "rides") {
    await pool.query(
      `UPDATE rides SET user_id=$2, captain_id=$3, pickup=$4, destination=$5, fare=$6, recommended_fare=$7, payment_method=$8, pickup_lat=$9, pickup_lng=$10, booking_for=$11, passenger_name=$12, passenger_phone=$13, currency=$14, bids=$15, vehicle=$16, status=$17, duration=$18, distance=$19, payment_id=$20, order_id=$21, signature=$22, otp=$23, messages=$24, base_fare=$25, booking_fee=$26, platform_fee=$27, driver_net=$28, payment_status=$29, rating=$30, review=$31, updated_at=$32 WHERE id=$1`,
      [
        id,
        String(updated.user),
        updated.captain ? String(updated.captain) : null,
        updated.pickup,
        updated.destination,
        updated.fare,
        updated.recommendedFare ?? null,
        updated.paymentMethod || "Cash",
        updated.pickupLat ?? null,
        updated.pickupLng ?? null,
        updated.bookingFor || "self",
        updated.passengerName || "",
        updated.passengerPhone || "",
        JSON.stringify(updated.currency || {}),
        JSON.stringify(updated.bids || []),
        updated.vehicle,
        updated.status,
        updated.duration ?? null,
        updated.distance ?? null,
        updated.paymentID || null,
        updated.orderId || null,
        updated.signature || null,
        updated.otp,
        JSON.stringify(updated.messages || []),
        updated.baseFare ?? null,
        updated.bookingFee ?? null,
        updated.platformFee ?? null,
        updated.driverNet ?? null,
        updated.paymentStatus || "pending",
        updated.rating ?? null,
        updated.review || "",
        now,
      ]
    );
  } else if (collection === "walletTransactions") {
    await pool.query(
      `UPDATE wallet_transactions SET status=$2, gateway_ref=$3, description=$4, updated_at=$5 WHERE id=$1`,
      [
        id,
        updated.status || "completed",
        updated.gatewayRef || "",
        updated.description || "",
        now,
      ]
    );
  } else if (collection === "payoutRequests") {
    await pool.query(
      `UPDATE payout_requests SET status=$2, gateway_ref=$3, note=$4, bank_details=$5, updated_at=$6 WHERE id=$1`,
      [
        id,
        updated.status || "pending",
        updated.gatewayRef || "",
        updated.note || "",
        JSON.stringify(updated.bankDetails || {}),
        now,
      ]
    );
  } else {
    const payload = { ...updated };
    delete payload._id;
    delete payload.createdAt;
    await pool.query(`UPDATE ${pgTableName(collection)} SET payload=$2 WHERE id=$1`, [
      id,
      JSON.stringify(payload),
    ]);
  }
  return { ...updated, updatedAt: now };
}

async function storeGetAll(collection) {
  const mode = getBackendMode();
  if (mode === "postgres") return pgGetAll(collection);
  if (mode === "firebase") {
    const { getFirestore } = require("./firebase-admin");
    const snap = await getFirestore().collection(collection).get();
    return snap.docs.map((d) => ({ _id: d.id, ...d.data() }));
  }
  return readLocalCollection(collection);
}

async function storeInsert(collection, doc) {
  const mode = getBackendMode();
  if (mode === "postgres") return pgInsert(collection, doc);
  const id = doc._id || crypto.randomUUID();
  const now = new Date().toISOString();
  const full = { ...doc, _id: id, createdAt: doc.createdAt || now, updatedAt: now };

  if (mode === "firebase") {
    const { getFirestore } = require("./firebase-admin");
    await getFirestore().collection(collection).doc(id).set(full);
    return full;
  }

  const all = readLocalCollection(collection);
  all.push(full);
  writeLocalCollection(collection, all);
  return full;
}

async function storeUpdateById(collection, id, updated) {
  const mode = getBackendMode();
  if (mode === "postgres") return pgUpdateById(collection, id, updated);
  const now = new Date().toISOString();
  const next = { ...updated, _id: id, updatedAt: now };

  if (mode === "firebase") {
    const { getFirestore } = require("./firebase-admin");
    await getFirestore().collection(collection).doc(String(id)).set(next, { merge: true });
    return next;
  }

  const all = readLocalCollection(collection);
  const idx = all.findIndex((r) => String(r._id) === String(id));
  if (idx !== -1) {
    all[idx] = next;
    writeLocalCollection(collection, all);
  }
  return next;
}

/**
 * Creates a Mongoose-compatible model wrapper backed by Postgres, Firebase, or Local Disk.
 */
function createAdapterModel(collection, options = {}) {
  const { hiddenFields = [], attachMethods = () => {}, statics = {}, populateResolvers = {} } = options;

  function hydrate(raw, includeHidden = []) {
    if (!raw) return null;
    const doc = { ...raw };
    for (const field of hiddenFields) {
      if (!includeHidden.includes(field)) {
        delete doc[field];
      }
    }
    attachMethods(doc, collection);
    doc.save = async function () {
      const toSave = { ...this };
      delete toSave.save;
      delete toSave.comparePassword;
      delete toSave.generateAuthToken;
      // Preserve hidden fields if stripped during read
      const existing = (await storeGetAll(collection)).find((r) => String(r._id) === String(this._id));
      for (const field of hiddenFields) {
        if (toSave[field] === undefined && existing?.[field] !== undefined) {
          toSave[field] = existing[field];
        }
      }
      const saved = await storeUpdateById(collection, this._id, toSave);
      Object.assign(this, saved);
      return this;
    };
    return doc;
  }

  async function applyPopulates(doc, populates) {
    if (!doc || populates.length === 0) return doc;
    for (const { field, select } of populates) {
      const resolver = populateResolvers[field];
      if (resolver) {
        doc[field] = await resolver(doc[field], select);
      }
    }
    return doc;
  }

  function makeQuery(execFn) {
    const includeHidden = [];
    const populates = [];
    const qb = {
      select(fields) {
        String(fields)
          .split(/\s+/)
          .filter((f) => f.startsWith("+"))
          .forEach((f) => includeHidden.push(f.slice(1)));
        return qb;
      },
      populate(field, select) {
        populates.push({ field, select });
        return qb;
      },
      then(resolve, reject) {
        return execFn(includeHidden, populates).then(resolve, reject);
      },
      catch(reject) {
        return execFn(includeHidden, populates).catch(reject);
      },
    };
    return qb;
  }

  const writeQueues = new Map();
  function enqueueWrite(key, fn) {
    const prev = writeQueues.get(key) || Promise.resolve();
    const next = prev.then(fn, fn);
    writeQueues.set(
      key,
      next.finally(() => {
        if (writeQueues.get(key) === next) {
          writeQueues.delete(key);
        }
      })
    );
    return next;
  }

  const model = {
    findOne(query = {}) {
      return makeQuery(async (includeHidden, populates) => {
        const all = await storeGetAll(collection);
        const match = all.find((r) => matchesQuery(r, query));
        const doc = hydrate(match, includeHidden);
        return applyPopulates(doc, populates);
      });
    },
    findById(id) {
      return model.findOne({ _id: id });
    },
    find(query = {}) {
      return makeQuery(async (includeHidden, populates) => {
        const all = await storeGetAll(collection);
        const matches = all.filter((r) => matchesQuery(r, query));
        const docs = matches.map((m) => hydrate(m, includeHidden));
        return Promise.all(docs.map((d) => applyPopulates(d, populates)));
      });
    },
    async create(data) {
      const defaults =
        collection === "users"
          ? { emailVerified: false, rides: [] }
          : collection === "captains"
          ? {
              emailVerified: false,
              rides: [],
              status: "inactive",
              location: { type: "Point", coordinates: [0, 0] },
            }
          : collection === "rides"
          ? { status: "pending", messages: [] }
          : {};
      const inserted = await storeInsert(collection, { ...defaults, ...data });
      return hydrate(inserted, hiddenFields);
    },
    async findOneAndUpdate(query, update) {
      return enqueueWrite(collection, async () => {
        const all = await storeGetAll(collection);
        const match = all.find((r) => matchesQuery(r, query));
        if (!match) return null;
        const merged = { ...match, ...update };
        const saved = await storeUpdateById(collection, match._id, merged);
        return hydrate(saved, hiddenFields);
      });
    },
    async findByIdAndUpdate(id, update) {
      return model.findOneAndUpdate({ _id: id }, update);
    },
    async deleteMany(query = {}) {
      const all = await storeGetAll(collection);
      const toDelete = all.filter((r) => matchesQuery(r, query));
      if (toDelete.length === 0) return { deletedCount: 0 };
      const mode = getBackendMode();
      const ids = toDelete.map((r) => String(r._id));
      if (mode === "postgres") {
        await ensurePgSchema();
        const pool = getPgPool();
        await pool.query(`DELETE FROM ${pgTableName(collection)} WHERE id = ANY($1::text[])`, [ids]);
      } else if (mode === "firebase") {
        const { getFirestore } = require("./firebase-admin");
        const db = getFirestore();
        await Promise.all(ids.map((id) => db.collection(collection).doc(id).delete()));
      } else {
        const remaining = all.filter((r) => !ids.includes(String(r._id)));
        writeLocalCollection(collection, remaining);
      }
      return { deletedCount: ids.length };
    },
    async deleteOne(query = {}) {
      const all = await storeGetAll(collection);
      const match = all.find((r) => matchesQuery(r, query));
      if (!match) return { deletedCount: 0 };
      return model.deleteMany({ _id: match._id });
    },
    ...statics,
  };

  return model;
}

module.exports = {
  createAdapterModel,
  getPgPool,
  ensurePgSchema,
  storeGetAll,
};
