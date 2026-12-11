import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { readWorkspace, writeWorkspace, syncFromDatabaseIfAvailable } from './storage.js';
import {
  initDatabase,
  isDatabaseConnected,
  checkDatabaseConnection,
  registerOrganization,
  loginUser,
  getUserByToken,
  listAllOrganizations,
  setOrganizationStatus,
  getOrgMembers,
  getOrgWorkspace,
  saveOrgWorkspace,
  getUserRoutines,
  saveUserRoutines,
  updateUserProfile,
} from './db.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 3001;
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

app.use(
  cors({
    origin: (origin, callback) => callback(null, true), // Allow all origins for dev flexibility
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json({ limit: '10mb' }));

// -----------------------------------------------------------------------------
// AUTHENTICATION MIDDLEWARE
// -----------------------------------------------------------------------------

app.use(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      const user = await getUserByToken(token);
      if (user) {
        req.user = user;
      }
    } catch (err) {
      console.warn('Token verification error:', err.message);
    }
  }
  next();
});

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'AUTHENTICATION_REQUIRED', message: 'Please log in to continue.' });
  }
  next();
}

function requireApprovedOrg(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'AUTHENTICATION_REQUIRED', message: 'Please log in to continue.' });
  }
  if (req.user.role === 'SUPERADMIN') {
    return res.status(403).json({
      error: 'SUPERADMIN_WORKSPACE_FORBIDDEN',
      message: 'Superadmin accounts are restricted to the Admin Portal and cannot manage organization workspaces or projects.',
    });
  }
  const status = req.user.organization?.status;
  if (status !== 'ACTIVE') {
    return res.status(403).json({
      error: 'ORGANIZATION_PENDING_APPROVAL',
      message: 'Your organization has not yet been approved by the platform administrator.',
      orgStatus: status,
      organization: req.user.organization,
    });
  }
  next();
}

function requireSuperadmin(req, res, next) {
  if (!req.user || req.user.role !== 'SUPERADMIN') {
    return res.status(403).json({ error: 'FORBIDDEN', message: 'Superadmin privileges required.' });
  }
  next();
}

// -----------------------------------------------------------------------------
// SYSTEM & HEALTH ENDPOINTS
// -----------------------------------------------------------------------------

app.get('/health', async (req, res) => {
  const dbActive = await checkDatabaseConnection();
  res.json({
    status: 'ok',
    service: 'WorkBoard Multi-Tenant Backend',
    timestamp: new Date().toISOString(),
    databaseConnected: dbActive,
    databaseEngine: 'PostgreSQL 18 (Local)',
  });
});

app.get('/api/database/status', async (req, res) => {
  const dbActive = await checkDatabaseConnection();
  res.json({
    connected: dbActive,
    engine: 'PostgreSQL 18',
    host: process.env.PGHOST || '127.0.0.1',
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE || 'postgres',
    user: process.env.PGUSER || 'postgres',
    hasPasswordConfigured: Boolean(process.env.PGPASSWORD),
    mode: dbActive ? 'PostgreSQL Active Multi-Tenant' : 'Local JSON Fallback',
  });
});

// -----------------------------------------------------------------------------
// AUTH & MULTI-TENANCY ENDPOINTS
// -----------------------------------------------------------------------------

// Organization Signup
app.post('/api/auth/signup-org', async (req, res) => {
  const { orgName, orgSlug, adminName, email, password } = req.body;
  if (!orgName || !adminName || !email || !password) {
    return res.status(400).json({ error: 'All fields (orgName, adminName, email, password) are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }

  try {
    const result = await registerOrganization({ orgName, orgSlug, adminName, email, password });
    res.status(201).json({
      message: 'Organization registered. Awaiting superadmin approval before actions are permitted.',
      ...result,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// User Login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  try {
    const result = await loginUser({ email, password });
    res.json(result);
  } catch (err) {
    res.status(401).json({ error: err.message });
  }
});

// Get Current User Profile & Organization Status
app.get('/api/auth/me', (req, res) => {
  if (!req.user) {
    return res.status(401).json({ user: null });
  }
  res.json({ user: req.user });
});

// -----------------------------------------------------------------------------
// SUPERADMIN APPROVAL & MANAGEMENT ENDPOINTS
// -----------------------------------------------------------------------------

// List all registered organizations with approval status
app.get('/api/admin/organizations', requireSuperadmin, async (req, res) => {
  try {
    const orgs = await listAllOrganizations();
    res.json(orgs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Approve, reject, or suspend organization
app.post('/api/admin/organizations/:orgId/status', requireSuperadmin, async (req, res) => {
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: 'Status is required' });

  try {
    const updated = await setOrganizationStatus(req.params.orgId, status, req.user.email);
    res.json({
      message: `Organization status successfully updated to ${status}.`,
      organization: updated,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// -----------------------------------------------------------------------------
// WORKSPACE ENDPOINTS (ORG-SCOPED WITH STRICT APPROVAL GATE)
// -----------------------------------------------------------------------------

// Get complete workspace state
app.get('/api/workspace', async (req, res) => {
  if (req.user) {
    if (req.user.role === 'SUPERADMIN') {
      return res.status(403).json({
        error: 'SUPERADMIN_WORKSPACE_FORBIDDEN',
        message: 'Superadmin accounts are restricted to the Admin Portal and do not manage organization workspaces or projects.',
      });
    }

    // If user's organization is pending or rejected
    if (req.user.organization?.status !== 'ACTIVE') {
      return res.status(403).json({
        error: 'ORGANIZATION_PENDING_APPROVAL',
        message: 'Your organization is awaiting approval by the platform administrator.',
        orgStatus: req.user.organization?.status,
        organization: req.user.organization,
        user: req.user,
      });
    }

    const [orgWs, orgMembers] = await Promise.all([
      getOrgWorkspace(req.user.orgId),
      getOrgMembers(req.user.orgId),
    ]);
    if (orgWs) {
      return res.json({
        ...orgWs,
        members: orgMembers,
        userName: req.user.name,
        userProfile: {
          id: req.user.id,
          name: req.user.name,
          email: req.user.email,
          title: req.user.title,
          bio: req.user.bio,
          initials: req.user.initials,
          color: req.user.avatarColor,
          timezone: req.user.timezone,
          statusMessage: req.user.statusMessage,
          statusEmoji: req.user.statusEmoji,
          defaultAssignToSelf: Boolean(req.user.defaultAssignToSelf),
          role: req.user.role,
        },
        organization: req.user.organization,
      });
    }
  }

  // Unauthenticated fallback
  const ws = readWorkspace();
  res.json(ws);
});

// Full update of workspace state
app.put('/api/workspace', async (req, res) => {
  const incoming = req.body;
  if (!incoming || !Array.isArray(incoming.projects)) {
    return res.status(400).json({ error: 'Invalid workspace format' });
  }

  if (req.user) {
    if (req.user.role === 'SUPERADMIN') {
      return res.status(403).json({
        error: 'SUPERADMIN_WORKSPACE_FORBIDDEN',
        message: 'Superadmin accounts are restricted to the Admin Portal and cannot create or modify projects.',
      });
    }

    // Enforce approval gate: PENDING/REJECTED orgs cannot save or modify data!
    if (req.user.organization?.status !== 'ACTIVE') {
      return res.status(403).json({
        error: 'ORGANIZATION_PENDING_APPROVAL',
        message: 'Actions are restricted while your organization is awaiting superadmin approval.',
      });
    }

    await saveOrgWorkspace(req.user.orgId, incoming);
    return res.json(incoming);
  }

  writeWorkspace(incoming);
  res.json(incoming);
});

// -----------------------------------------------------------------------------
// USER ROUTINES (HABIT TRACKER) ENDPOINTS
// -----------------------------------------------------------------------------

app.get('/api/routines', async (req, res) => {
  if (req.user) {
    if (req.user.role === 'SUPERADMIN') {
      return res.status(403).json({
        error: 'SUPERADMIN_WORKSPACE_FORBIDDEN',
        message: 'Superadmin accounts are restricted to the Admin Portal.',
      });
    }
    if (req.user.organization?.status !== 'ACTIVE') {
      return res.status(403).json({
        error: 'ORGANIZATION_PENDING_APPROVAL',
        message: 'Routines are unavailable until organization is approved.',
      });
    }
    const routines = await getUserRoutines(req.user.orgId, req.user.id);
    return res.json(routines);
  }
  res.json([]);
});

app.put('/api/routines', async (req, res) => {
  if (req.user) {
    if (req.user.role === 'SUPERADMIN') {
      return res.status(403).json({
        error: 'SUPERADMIN_WORKSPACE_FORBIDDEN',
        message: 'Superadmin accounts are restricted to the Admin Portal.',
      });
    }
    if (req.user.organization?.status !== 'ACTIVE') {
      return res.status(403).json({
        error: 'ORGANIZATION_PENDING_APPROVAL',
        message: 'Actions are restricted while organization is awaiting approval.',
      });
    }
    const habits = Array.isArray(req.body.habits) ? req.body.habits : [];
    await saveUserRoutines(req.user.orgId, req.user.id, habits);
    return res.json({ success: true, count: habits.length });
  }
  res.json({ success: true, count: 0 });
});

// -----------------------------------------------------------------------------
// USER PROFILE UPDATE ENDPOINT
// -----------------------------------------------------------------------------

app.patch('/api/user/profile', async (req, res) => {
  if (req.user) {
    const updated = await updateUserProfile(req.user.id, req.body);
    return res.json(updated || req.body);
  }
  res.json(req.body);
});

// -----------------------------------------------------------------------------
// SERVER BOOTSTRAP
// -----------------------------------------------------------------------------

app.listen(port, async () => {
  console.log(`WorkBoard Multi-Tenant Backend running on http://localhost:${port}`);
  try {
    await initDatabase();
    await syncFromDatabaseIfAvailable();
  } catch (err) {
    console.warn('Initial database connection notice:', err.message);
  }
});
