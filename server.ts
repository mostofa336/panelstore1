import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';

interface Transaction {
  id: string;
  type: 'bonus' | 'purchase' | 'adjustment';
  amount: number;
  note: string;
  createdAt: string;
}

interface UserRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  passwordHash: string;
  balance: number;
  createdAt: string;
  transactions: Transaction[];
}

interface KeyRecord {
  key: string;
  source: 'stock' | 'vendor_api' | 'demo';
  orderId: string;
  userId: string;
  productName: string;
  variationLabel: string;
  status: 'ACTIVE' | 'EXPIRED';
  createdAt: string;
  expiresAt: string;
}

interface OrderRecord {
  id: string;
  userId: string;
  userName: string;
  productName: string;
  variationId: string;
  variationLabel: string;
  unitPrice: number;
  quantity: number;
  totalCost: number;
  paymentMethod: 'wallet' | 'payment_gateway';
  trxId?: string;
  status: 'completed' | 'pending';
  keySource?: 'stock' | 'vendor_api' | 'demo';
  keys: string[];
  expiresAt?: string;
  createdAt: string;
}

interface SessionRecord {
  userId: string;
  createdAt: string;
}

interface SliderRecord {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl: string;
  createdAt: string;
}

interface VendorApiConfig {
  endpointUrl: string;
  apiKey: string;
  method: 'POST' | 'GET';
}

interface StoreDatabase {
  users: UserRecord[];
  orders: OrderRecord[];
  keys: KeyRecord[];
  keyStock: Record<string, string[]>;
  vendorApis: Record<string, VendorApiConfig>;
  sliders: SliderRecord[];
  sessions: Record<string, SessionRecord>;
}

interface VariationItem {
  id: string;
  productName: string;
  productSlug: string;
  label: string;
  price: number;
}

const PORT = 3000;
const HOST = '0.0.0.0';
const SIGNUP_BONUS_TK = 5;
const FIREBASE_RTDB_URL = 'https://leader-shop-98cd2-default-rtdb.asia-southeast1.firebasedatabase.app';
const SITE_DIR = path.resolve(process.cwd(), 'site');
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'store-db.json');

const DEFAULT_SLIDERS: SliderRecord[] = [
  {
    id: 'slide-default-1',
    title: 'কিভাবে প্যানেল কিনবেন',
    imageUrl: 'uploads/media/158/01M7PACW53HMDXZ77Z1DGB30SG.png',
    linkUrl: 'https://youtu.be/-edlqydylJc?si=mG8wBNGY9N2KlaV3',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'slide-default-2',
    title: 'India & International Payment Way',
    imageUrl: 'uploads/media/168/01M8RXEQHBE47WRADMJJTD8H4S.png',
    linkUrl: '',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

function loadDatabase(): StoreDatabase {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreDatabase>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        keys: Array.isArray(parsed.keys) ? parsed.keys : [],
        keyStock: parsed.keyStock && typeof parsed.keyStock === 'object' ? parsed.keyStock : {},
        vendorApis: parsed.vendorApis && typeof parsed.vendorApis === 'object' ? parsed.vendorApis : {},
        sliders: Array.isArray(parsed.sliders) && parsed.sliders.length > 0 ? parsed.sliders : [...DEFAULT_SLIDERS],
        sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
      };
    }
  } catch (err) {
    console.error('Failed to load store-db.json, initializing fresh DB:', err);
  }
  return {
    users: [],
    orders: [],
    keys: [],
    keyStock: {},
    vendorApis: {},
    sliders: [...DEFAULT_SLIDERS],
    sessions: {},
  };
}

const db: StoreDatabase = loadDatabase();

function saveDatabase(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save store-db.json:', err);
  }
}

function syncRtdbPath(rtdbPath: string, payload: unknown): void {
  const url = `${FIREBASE_RTDB_URL}/lps_store/${rtdbPath}.json`;
  fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

function getRecentOrdersPayload() {
  return db.orders
    .filter((o) => o.status === 'completed')
    .slice(0, 5)
    .map((o) => ({
      userName: o.userName,
      variationLabel: o.variationLabel,
      totalCost: o.totalCost,
      status: o.status,
      productName: o.productName,
    }));
}

function syncPublicStateToFirebase(): void {
  fetch(`${FIREBASE_RTDB_URL}/lps_store/sliders.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((existing) => {
      if (!existing) {
        syncRtdbPath('sliders', db.sliders);
      }
    })
    .catch(() => {});
  if (db.orders.length > 0) {
    syncRtdbPath('recentOrders', getRecentOrdersPayload());
  }
}

function buildVariationCatalog(): Map<string, VariationItem> {
  const catalog = new Map<string, VariationItem>();
  const topupDir = path.join(SITE_DIR, 'topup');
  if (!fs.existsSync(topupDir)) return catalog;

  for (const fileName of fs.readdirSync(topupDir)) {
    if (!fileName.endsWith('.html')) continue;
    const content = fs.readFileSync(path.join(topupDir, fileName), 'utf8');
    const titleMatch = content.match(/<h2 class="text-lg font-bold capitalize m-0"[^>]*>([\s\S]*?)<\/h2>/i);
    const productName = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : fileName.replace(/\.html$/i, '');
    const productSlug = fileName.replace(/\.html$/i, '');

    const regex = /id="(\d+)"\s+data-price="([^"]+)"[\s\S]*?<span class="text-xs font-primary text-left"[^>]*>([\s\S]*?)<\/span>/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      const id = match[1];
      const price = Number.parseFloat(match[2]);
      const label = match[3].replace(/\s+/g, ' ').trim();
      if (id && Number.isFinite(price)) {
        catalog.set(id, { id, productName, productSlug, label, price });
      }
    }
  }
  return catalog;
}

const VARIATIONS_CATALOG = buildVariationCatalog();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    cookies[k] = decodeURIComponent(v);
  }
  return cookies;
}

function extractToken(req: Request, cookieName: string): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req);
  return cookies[cookieName] ?? null;
}

function getAuthenticatedUser(req: Request): UserRecord | null {
  const token = extractToken(req, 'lps_session');
  if (!token) return null;
  const session = db.sessions[token];
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.userId);
  return user ?? null;
}

function isSecureRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.includes('https')) return true;
  return req.secure;
}

function setCookie(req: Request, res: Response, name: string, value: string, maxAgeSec: number): void {
  if (isSecureRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=${maxAgeSec}`,
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`,
    );
  }
}

function sanitizeUser(user: UserRecord) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    balance: user.balance,
    createdAt: user.createdAt,
    transactions: user.transactions.slice(0, 20),
  };
}

function isSafeEndpointUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function formatProductCode(productName: string): string {
  const cleaned = productName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join('');
  return (cleaned || 'PANEL').slice(0, 10);
}

function formatDurationCode(label: string): string {
  const m = label.match(/(\d+)\s*([a-zA-Z]+)/);
  if (!m) return 'KEY';
  const num = m[1];
  const unit = m[2].toLowerCase().startsWith('h') ? 'H' : 'D';
  return `${num}${unit}`;
}

function computeExpiryDate(label: string, fromDate: Date): string {
  const m = label.match(/(\d+)\s*([a-zA-Z]+)/);
  let ms = 24 * 60 * 60 * 1000;
  if (m) {
    const val = Number.parseInt(m[1], 10) || 1;
    const isHours = m[2].toLowerCase().startsWith('h');
    ms = val * (isHours ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000);
  }
  return new Date(fromDate.getTime() + ms).toISOString();
}

function generateDemoKey(productName: string, label: string): string {
  const pCode = formatProductCode(productName);
  const dCode = formatDurationCode(label);
  const hex = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `LPS-${pCode}-${dCode}-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

async function fetchVendorApiKeys(
  config: VendorApiConfig,
  variation: VariationItem,
  quantity: number,
): Promise<string[] | null> {
  if (!isSafeEndpointUrl(config.endpointUrl)) return null;
  try {
    const url = new URL(config.endpointUrl);
    if (config.method === 'GET') {
      url.searchParams.set('apikey', config.apiKey);
      url.searchParams.set('duration', variation.label);
      url.searchParams.set('product', variation.productName);
      url.searchParams.set('quantity', String(quantity));
    }
    const resp = await fetch(url.toString(), {
      method: config.method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
        'X-API-Key': config.apiKey,
      },
      body:
        config.method === 'POST'
          ? JSON.stringify({
              api_key: config.apiKey,
              variation_id: variation.id,
              product: variation.productName,
              duration: variation.label,
              quantity,
            })
          : undefined,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { key?: string; keys?: string[]; data?: { key?: string; keys?: string[] } };
    if (Array.isArray(data.keys) && data.keys.length >= quantity) return data.keys.slice(0, quantity);
    if (data.key && quantity === 1) return [String(data.key)];
    if (data.data && Array.isArray(data.data.keys) && data.data.keys.length >= quantity) {
      return data.data.keys.slice(0, quantity);
    }
    if (data.data && data.data.key && quantity === 1) return [String(data.data.key)];
  } catch (err) {
    console.error('Vendor API error:', err);
  }
  return null;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function getExpectedHost(req: Request): string {
  const fwd = req.headers['x-forwarded-host'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().toLowerCase();
  }
  return String(req.headers.host ?? '').trim().toLowerCase();
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const hasBearer = typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ');
  if (hasBearer) {
    next();
    return;
  }
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    next();
    return;
  }
  const cookies = parseCookies(req);
  if (!cookies.lps_session) {
    next();
    return;
  }
  const expectedHost = getExpectedHost(req);
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const referer = typeof req.headers.referer === 'string' ? req.headers.referer : '';
  const sourceUrl = origin || referer;
  if (sourceUrl && expectedHost) {
    try {
      const parsed = new URL(sourceUrl);
      if (parsed.host.toLowerCase() === expectedHost) {
        next();
        return;
      }
    } catch {
      // fall through to deny
    }
  }
  res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
});

// User Auth API
app.get('/api/auth/me', (req: Request, res: Response) => {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.json({ authenticated: false });
    return;
  }
  const userOrders = db.orders
    .filter((o) => o.userId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.json({
    authenticated: true,
    user: sanitizeUser(user),
    orders: userOrders,
  });
});

function handleRegister(req: Request, res: Response, isFormPost = false): void {
  const name = String(req.body?.name ?? '').trim();
  const phone = String(req.body?.phone ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const passwordConfirmation = String(req.body?.password_confirmation ?? '');

  const fail = (status: number, error: string) => {
    if (isFormPost) {
      res.redirect(`/register.html?error=${encodeURIComponent(error)}`);
      return;
    }
    res.status(status).json({ ok: false, error });
  };

  if (!name || !phone || !email || !password) {
    fail(400, 'সকল তথ্য সঠিকভাবে পূরণ করুন (All fields are required).');
    return;
  }
  if (password.length < 4) {
    fail(400, 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
    return;
  }
  if (password !== passwordConfirmation) {
    fail(400, 'পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না।');
    return;
  }
  if (db.users.some((u) => u.email === email)) {
    fail(409, 'এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট খোলা হয়েছে।');
    return;
  }

  const now = new Date().toISOString();
  const userId = crypto.randomUUID();
  const newUser: UserRecord = {
    id: userId,
    name,
    phone,
    email,
    passwordHash: hashPassword(password),
    balance: SIGNUP_BONUS_TK,
    createdAt: now,
    transactions: [
      {
        id: crypto.randomUUID(),
        type: 'bonus',
        amount: SIGNUP_BONUS_TK,
        note: `Welcome Signup Bonus (৳${SIGNUP_BONUS_TK})`,
        createdAt: now,
      },
    ],
  };

  db.users.push(newUser);
  const sessionToken = crypto.randomBytes(24).toString('hex');
  db.sessions[sessionToken] = { userId, createdAt: now };
  saveDatabase();
  syncRtdbPath(`users/${userId}`, sanitizeUser(newUser));
  setCookie(req, res, 'lps_session', sessionToken, 60 * 60 * 24 * 30);

  if (isFormPost) {
    res.redirect('/account.html');
    return;
  }

  res.json({
    ok: true,
    token: sessionToken,
    user: sanitizeUser(newUser),
    message: `অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে! আপনি ৳${SIGNUP_BONUS_TK} টাকা বোনাস পেয়েছেন।`,
  });
}

function handleLogin(req: Request, res: Response, isFormPost = false): void {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  const fail = (status: number, error: string) => {
    if (isFormPost) {
      res.redirect(`/login.html?error=${encodeURIComponent(error)}`);
      return;
    }
    res.status(status).json({ ok: false, error });
  };

  if (!email || !password) {
    fail(400, 'ইমেইল এবং পাসওয়ার্ড দিন।');
    return;
  }

  const user = db.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    fail(401, 'ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে।');
    return;
  }

  const sessionToken = crypto.randomBytes(24).toString('hex');
  db.sessions[sessionToken] = { userId: user.id, createdAt: new Date().toISOString() };
  saveDatabase();
  setCookie(req, res, 'lps_session', sessionToken, 60 * 60 * 24 * 30);

  if (isFormPost) {
    res.redirect('/index.html');
    return;
  }

  res.json({
    ok: true,
    token: sessionToken,
    user: sanitizeUser(user),
    message: 'সফলভাবে লগইন হয়েছে!',
  });
}

app.post('/api/auth/register', (req: Request, res: Response) => handleRegister(req, res, false));
app.post(['/register', '/register.html'], (req: Request, res: Response) => handleRegister(req, res, true));

app.post('/api/auth/login', (req: Request, res: Response) => handleLogin(req, res, false));
app.post(['/login', '/login.html'], (req: Request, res: Response) => handleLogin(req, res, true));

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const token = extractToken(req, 'lps_session');
  if (token && db.sessions[token]) {
    delete db.sessions[token];
    saveDatabase();
  }
  setCookie(req, res, 'lps_session', '', 0);
  res.json({ ok: true });
});

app.post(['/api/auth/forgot-password', '/forgot-password', '/forgot-password.html'], (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ ok: false, error: 'দয়া করে আপনার ইমেইল দিন।' });
    return;
  }
  res.json({
    ok: true,
    message: 'পাসওয়ার্ড রিসেটের জন্য @mia_shab টেলিগ্রামে যোগাযোগ করুন অথবা নতুন অ্যাকাউন্ট তৈরি করুন।',
  });
});

// Public Sliders & Recent Orders API
app.get('/api/sliders', (_req: Request, res: Response) => {
  res.json({ sliders: db.sliders });
});

app.get('/api/orders/recent', (_req: Request, res: Response) => {
  res.json({ orders: getRecentOrdersPayload() });
});

// Buy & Key Generation API
app.post(['/api/orders/buy', '/topup/buynow'], async (req: Request, res: Response) => {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ ok: false, error: 'প্রোডাক্ট কেনার জন্য অনুগ্রহ করে প্রথমে লগইন করুন।' });
    return;
  }

  const variationId = String(req.body?.variation_id ?? '').trim();
  const quantityRaw = Number.parseInt(String(req.body?.quantity ?? '1'), 10);
  const paymentMethod = req.body?.payment_method === 'payment_gateway' ? 'payment_gateway' : 'wallet';
  const trxId = String(req.body?.trx_id ?? '').trim();

  if (!variationId) {
    res.status(400).json({ ok: false, error: 'দয়া করে একটি প্যাকেজ সিলেক্ট করুন।' });
    return;
  }

  const variation = VARIATIONS_CATALOG.get(variationId);
  if (!variation) {
    res.status(404).json({ ok: false, error: 'সিলেক্ট করা প্যাকেজটি পাওয়া যায়নি।' });
    return;
  }

  const quantity = Number.isFinite(quantityRaw) && quantityRaw >= 1 && quantityRaw <= 20 ? quantityRaw : 1;
  const totalCost = variation.price * quantity;
  const nowDate = new Date();
  const now = nowDate.toISOString();

  if (paymentMethod === 'wallet') {
    if (user.balance < totalCost) {
      res.status(400).json({
        ok: false,
        error: `আপনার ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই! ব্যালেন্স: ৳${user.balance}, প্রয়োজন: ৳${totalCost}`,
      });
      return;
    }

    const stockList = db.keyStock[variationId] ?? [];
    let deliveredKeys: string[] = [];
    let keySource: 'stock' | 'vendor_api' | 'demo' = 'demo';

    if (stockList.length >= quantity) {
      deliveredKeys = stockList.splice(0, quantity);
      db.keyStock[variationId] = stockList;
      keySource = 'stock';
    } else if (db.vendorApis[variationId] || db.vendorApis[variation.productSlug]) {
      const apiCfg = db.vendorApis[variationId] || db.vendorApis[variation.productSlug];
      const apiKeys = await fetchVendorApiKeys(apiCfg, variation, quantity);
      if (apiKeys && apiKeys.length >= quantity) {
        deliveredKeys = apiKeys;
        keySource = 'vendor_api';
      }
    }

    if (deliveredKeys.length === 0) {
      deliveredKeys = Array.from({ length: quantity }, () =>
        generateDemoKey(variation.productName, variation.label),
      );
      keySource = 'demo';
    }

    user.balance = Math.max(0, user.balance - totalCost);
    user.transactions.unshift({
      id: crypto.randomUUID(),
      type: 'purchase',
      amount: -totalCost,
      note: `${variation.productName} (${variation.label} x${quantity})`,
      createdAt: now,
    });

    const orderId = `LPS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const expiresAt = computeExpiryDate(variation.label, nowDate);

    for (const k of deliveredKeys) {
      db.keys.unshift({
        key: k,
        source: keySource,
        orderId,
        userId: user.id,
        productName: variation.productName,
        variationLabel: variation.label,
        status: 'ACTIVE',
        createdAt: now,
        expiresAt,
      });
    }

    const order: OrderRecord = {
      id: orderId,
      userId: user.id,
      userName: user.name,
      productName: variation.productName,
      variationId: variation.id,
      variationLabel: variation.label,
      unitPrice: variation.price,
      quantity,
      totalCost,
      paymentMethod: 'wallet',
      status: 'completed',
      keySource,
      keys: deliveredKeys,
      expiresAt,
      createdAt: now,
    };

    db.orders.unshift(order);
    saveDatabase();
    syncRtdbPath(`users/${user.id}`, sanitizeUser(user));
    syncRtdbPath('recentOrders', getRecentOrdersPayload());

    const message =
      keySource === 'stock'
        ? 'অর্ডার সফল! আসল স্টক করা লাইসেন্স Key ডেলিভারি হয়েছে।'
        : keySource === 'vendor_api'
          ? 'অর্ডার সফল! রিসেলার API থেকে আসল Key জেনারেট হয়েছে।'
          : 'অর্ডার সফল! ডেমো স্টোর Key জেনারেট হয়েছে (Admin Stock-এ আসল Key যোগ করা নেই)।';

    res.json({
      ok: true,
      order,
      newBalance: user.balance,
      message,
    });
    return;
  }

  if (!trxId) {
    res.status(400).json({ ok: false, error: 'Instant Pay ব্যবহার করতে অনুগ্রহ করে Transaction ID দিন।' });
    return;
  }

  const pendingOrder: OrderRecord = {
    id: `LPS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    userId: user.id,
    userName: user.name,
    productName: variation.productName,
    variationId: variation.id,
    variationLabel: variation.label,
    unitPrice: variation.price,
    quantity,
    totalCost,
    paymentMethod: 'payment_gateway',
    trxId,
    status: 'pending',
    keys: [],
    createdAt: now,
  };

  db.orders.unshift(pendingOrder);
  saveDatabase();

  res.json({
    ok: true,
    order: pendingOrder,
    newBalance: user.balance,
    message: 'আপনার পেমেন্ট রিকোয়েস্ট জমা হয়েছে! ভেরিফিকেশনের পর Key পেয়ে যাবেন।',
  });
});

// Key Verification API
app.all('/api/keys/verify', (req: Request, res: Response) => {
  const key = String(req.body?.key ?? req.query?.key ?? '').trim().toUpperCase();
  if (!key) {
    res.status(400).json({ valid: false, error: 'দয়া করে একটি লাইসেন্স Key দিন।' });
    return;
  }
  const record = db.keys.find((k) => k.key.toUpperCase() === key);
  if (!record) {
    res.status(404).json({ valid: false, status: 'INVALID', error: 'Key-টি সঠিক নয় বা পাওয়া যায়নি।' });
    return;
  }
  const expired = new Date(record.expiresAt).getTime() <= Date.now();
  const status = expired ? 'EXPIRED' : 'ACTIVE';
  res.json({
    valid: !expired,
    status,
    source: record.source,
    key: record.key,
    productName: record.productName,
    variationLabel: record.variationLabel,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
  });
});

// PWA Manifest & Service Worker routes
app.get(['/manifest.webmanifest', '/manifest.json'], (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.sendFile(path.join(SITE_DIR, 'manifest.webmanifest'));
});

app.get('/sw.js', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Service-Worker-Allowed', '/');
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(SITE_DIR, 'sw.js'));
});

// Clean page route aliases
app.get('/', (_req: Request, res: Response) => {
  res.sendFile(path.join(SITE_DIR, 'index.html'));
});

app.get(['/account', '/account.html'], (_req: Request, res: Response) => {
  res.sendFile(path.join(SITE_DIR, 'account.html'));
});

app.get(['/login', '/login.html'], (_req: Request, res: Response) => {
  res.sendFile(path.join(SITE_DIR, 'login.html'));
});

app.get(['/register', '/register.html'], (_req: Request, res: Response) => {
  res.sendFile(path.join(SITE_DIR, 'register.html'));
});

app.get(['/forgot-password', '/forgot-password.html'], (_req: Request, res: Response) => {
  res.sendFile(path.join(SITE_DIR, 'forgot-password.html'));
});

app.get(['/page/contact-us', '/page/contact-us.html'], (_req: Request, res: Response) => {
  res.sendFile(path.join(SITE_DIR, 'page', 'contact-us.html'));
});

app.get('/topup/:slug', (req: Request, res: Response, next: NextFunction) => {
  const rawSlug = decodeURIComponent(String(req.params.slug ?? ''));
  const fileName = rawSlug.endsWith('.html') ? rawSlug : `${rawSlug}.html`;
  const topupBase = path.resolve(SITE_DIR, 'topup');
  const target = path.resolve(topupBase, fileName);
  if (target.startsWith(topupBase + path.sep) && fs.existsSync(target)) {
    res.sendFile(target);
    return;
  }
  next();
});

app.use(express.static(SITE_DIR));

app.use((req: Request, res: Response) => {
  if (req.path.startsWith('/api/')) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  res.sendFile(path.join(SITE_DIR, 'index.html'));
});

app.listen(PORT, HOST, () => {
  syncPublicStateToFirebase();
  console.log(`LEADER PANEL SHOP server running at http://${HOST}:${PORT} (${VARIATIONS_CATALOG.size} variations loaded)`);
});
