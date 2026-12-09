const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { getBackendMode, getDataDir } = require("./backend-config");

let pgPool = null;
let pgSchemaInitialized = false;

function getPgPool() {
  if (!pgPool) {
    const { Pool } = require("pg");
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.PG_SSL === "false" || process.env.NODE_ENV === "development"
          ? false
          : process.env.DATABASE_URL?.includes("localhost") ||
            process.env.DATABASE_URL?.includes("127.0.0.1")
          ? false
          : { rejectUnauthorized: false },
    });
  }
  return pgPool;
}

async function ensurePgSchema() {
  if (pgSchemaInitialized) return;
  const pool = getPgPool();
  const schemaPath = path.join(__dirname, "..", "schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");
  await pool.query(sql);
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
        vehicle: row.vehicle,
        status: row.status,
        duration: row.duration != null ? Number(row.duration) : undefined,
        distance: row.distance != null ? Number(row.distance) : undefined,
        paymentID: row.payment_id,
        orderId: row.order_id,
        signature: row.signature,
        otp: row.otp,
        messages: Array.isArray(row.messages) ? row.messages : [],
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
  const { rows } = await pool.query(`SELECT * FROM ${collection}`);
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
      `INSERT INTO users (id, firstname, lastname, email, password, phone, socket_id, email_verified, rides, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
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
        full.createdAt,
        full.updatedAt,
      ]
    );
  } else if (collection === "captains") {
    await pool.query(
      `INSERT INTO captains (id, firstname, lastname, email, password, phone, socket_id, rides, status, vehicle, location, email_verified, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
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
        full.createdAt,
        full.updatedAt,
      ]
    );
  } else if (collection === "rides") {
    await pool.query(
      `INSERT INTO rides (id, user_id, captain_id, pickup, destination, fare, vehicle, status, duration, distance, payment_id, order_id, signature, otp, messages, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        id,
        String(full.user),
        full.captain ? String(full.captain) : null,
        full.pickup,
        full.destination,
        full.fare,
        full.vehicle,
        full.status || "pending",
        full.duration ?? null,
        full.distance ?? null,
        full.paymentID || null,
        full.orderId || null,
        full.signature || null,
        full.otp,
        JSON.stringify(full.messages || []),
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
      `UPDATE users SET firstname=$2, lastname=$3, email=$4, password=$5, phone=$6, socket_id=$7, email_verified=$8, rides=$9, updated_at=$10 WHERE id=$1`,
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
        now,
      ]
    );
  } else if (collection === "captains") {
    await pool.query(
      `UPDATE captains SET firstname=$2, lastname=$3, email=$4, password=$5, phone=$6, socket_id=$7, rides=$8, status=$9, vehicle=$10, location=$11, email_verified=$12, updated_at=$13 WHERE id=$1`,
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
        now,
      ]
    );
  } else if (collection === "rides") {
    await pool.query(
      `UPDATE rides SET user_id=$2, captain_id=$3, pickup=$4, destination=$5, fare=$6, vehicle=$7, status=$8, duration=$9, distance=$10, payment_id=$11, order_id=$12, signature=$13, otp=$14, messages=$15, updated_at=$16 WHERE id=$1`,
      [
        id,
        String(updated.user),
        updated.captain ? String(updated.captain) : null,
        updated.pickup,
        updated.destination,
        updated.fare,
        updated.vehicle,
        updated.status,
        updated.duration ?? null,
        updated.distance ?? null,
        updated.paymentID || null,
        updated.orderId || null,
        updated.signature || null,
        updated.otp,
        JSON.stringify(updated.messages || []),
        now,
      ]
    );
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
      const all = await storeGetAll(collection);
      const match = all.find((r) => matchesQuery(r, query));
      if (!match) return null;
      const merged = { ...match, ...update };
      const saved = await storeUpdateById(collection, match._id, merged);
      return hydrate(saved, hiddenFields);
    },
    async findByIdAndUpdate(id, update) {
      return model.findOneAndUpdate({ _id: id }, update);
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
