import pg from 'pg';
import dotenv from 'dotenv';
import crypto from 'node:crypto';

dotenv.config();

const { Pool } = pg;

const connectionString =
  process.env.DATABASE_URL ||
  `postgresql://${encodeURIComponent(process.env.PGUSER || 'postgres')}:${encodeURIComponent(
    process.env.PGPASSWORD || ''
  )}@${process.env.PGHOST || '127.0.0.1'}:${process.env.PGPORT || 5432}/${
    process.env.PGDATABASE || 'postgres'
  }`;

export let pool = null;
let isConnected = false;

export function getPool() {
  if (!pool && process.env.PGPASSWORD) {
    try {
      pool = new Pool({
        connectionString,
        connectionTimeoutMillis: 3000,
      });
      pool.on('error', (err) => {
        console.warn('PostgreSQL pool error:', err.message);
        isConnected = false;
      });
    } catch (err) {
      console.warn('Failed to construct PostgreSQL pool:', err.message);
      pool = null;
    }
  }
  return pool;
}

// -----------------------------------------------------------------------------
// PASSWORD & TOKEN UTILITIES (ZERO EXTERNAL DEPENDENCIES)
// -----------------------------------------------------------------------------

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password, salt, storedHash) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(storedHash, 'hex'));
}

export function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

// -----------------------------------------------------------------------------
// DATABASE INITIALIZATION & MIGRATIONS
// -----------------------------------------------------------------------------

export async function checkDatabaseConnection() {
  const p = getPool();
  if (!p) return false;
  try {
    const client = await p.connect();
    try {
      await client.query('SELECT 1;');
      isConnected = true;
      return true;
    } finally {
      client.release();
    }
  } catch (err) {
    isConnected = false;
    return false;
  }
}

export async function initDatabase() {
  const p = getPool();
  if (!p) return false;

  try {
    const client = await p.connect();
    try {
      // 1. Legacy workspace table (kept for backward compatibility & fallback)
      await client.query(`
        CREATE TABLE IF NOT EXISTS taskmanager_workspace (
          id VARCHAR(64) PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      // 2. Organizations table
      await client.query(`
        CREATE TABLE IF NOT EXISTS organizations (
          id VARCHAR(64) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          slug VARCHAR(255) UNIQUE NOT NULL,
          status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          approved_at TIMESTAMPTZ,
          approved_by VARCHAR(64)
        );
      `);

      // 3. Users table
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id VARCHAR(64) PRIMARY KEY,
          org_id VARCHAR(64) REFERENCES organizations(id) ON DELETE CASCADE,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          salt TEXT NOT NULL,
          role VARCHAR(32) NOT NULL DEFAULT 'MEMBER',
          title VARCHAR(255) DEFAULT 'Team Member',
          bio TEXT DEFAULT '',
          initials VARCHAR(8) DEFAULT 'TM',
          avatar_color VARCHAR(32) DEFAULT '#1d4e3b',
          timezone VARCHAR(64) DEFAULT 'America/New_York (GMT-5)',
          status_message TEXT DEFAULT '',
          status_emoji VARCHAR(16) DEFAULT '🌿',
          default_assign_to_self BOOLEAN NOT NULL DEFAULT FALSE,
          token TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      await client.query(`
        ALTER TABLE users
        ADD COLUMN IF NOT EXISTS default_assign_to_self BOOLEAN NOT NULL DEFAULT FALSE;
      `);

      // 4. Per-Organization Workspace table
      await client.query(`
        CREATE TABLE IF NOT EXISTS org_workspaces (
          org_id VARCHAR(64) PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
          workspace_name VARCHAR(255) NOT NULL,
          announcement TEXT DEFAULT '',
          data JSONB NOT NULL DEFAULT '{"projects": [], "trashItems": []}'::jsonb,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      // 5. Per-User Routines & Habits table
      await client.query(`
        CREATE TABLE IF NOT EXISTS user_routines (
          id VARCHAR(64) PRIMARY KEY,
          org_id VARCHAR(64) REFERENCES organizations(id) ON DELETE CASCADE,
          user_id VARCHAR(64) REFERENCES users(id) ON DELETE CASCADE,
          name VARCHAR(255) NOT NULL,
          target VARCHAR(255) DEFAULT 'Daily practice',
          categories JSONB DEFAULT '["morning"]'::jsonb,
          dot_color VARCHAR(32) DEFAULT '#006946',
          days JSONB DEFAULT '{}'::jsonb,
          scheduled_days JSONB DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
          sort_order INTEGER DEFAULT 0,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      // Idempotent migrations for existing user_routines tables
      await client.query(`
        ALTER TABLE user_routines
        ADD COLUMN IF NOT EXISTS scheduled_days JSONB DEFAULT '[0,1,2,3,4,5,6]'::jsonb;
      `);
      await client.query(`
        ALTER TABLE user_routines
        ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0;
      `);

      // 6. Seed Superadmin Account
      const sysOrgId = 'org-system-superadmin';
      await client.query(`
        INSERT INTO organizations (id, name, slug, status, created_at, approved_at, approved_by)
        VALUES ('${sysOrgId}', 'System Administration', 'system', 'ACTIVE', NOW(), NOW(), 'system')
        ON CONFLICT (id) DO NOTHING;
      `);

      await client.query(`
        INSERT INTO org_workspaces (org_id, workspace_name, announcement, data)
        VALUES ('${sysOrgId}', 'System Administration', 'Welcome Superadmin', '{"projects": [], "trashItems": []}'::jsonb)
        ON CONFLICT (org_id) DO NOTHING;
      `);

      const { hash: adminHash, salt: adminSalt } = hashPassword('Test@12345');
      await client.query(`
        INSERT INTO users (id, org_id, name, email, password_hash, salt, role, title, initials, avatar_color)
        VALUES (
          'usr-superadmin-primary',
          '${sysOrgId}',
          'Superadmin',
          'admin@gmail.com',
          '${adminHash}',
          '${adminSalt}',
          'SUPERADMIN',
          'Platform Administrator',
          'SA',
          '#0f172a'
        )
        ON CONFLICT (email) DO UPDATE
        SET password_hash = EXCLUDED.password_hash,
            salt = EXCLUDED.salt,
            role = 'SUPERADMIN';
      `);
      console.log('Verified Superadmin: admin@gmail.com / Test@12345');

      isConnected = true;
      console.log('Local PostgreSQL multi-tenant tables initialized successfully.');
      return true;
    } finally {
      client.release();
    }
  } catch (err) {
    console.warn('Local PostgreSQL init notice:', err.message);
    isConnected = false;
    return false;
  }
}

// -----------------------------------------------------------------------------
// MULTI-TENANT AUTH & ORGANIZATION METHODS
// -----------------------------------------------------------------------------

export async function registerOrganization({ orgName, orgSlug, adminName, email, password }) {
  const p = getPool();
  if (!p) throw new Error('Database pool unavailable');

  const normalizedSlug = (orgSlug || orgName)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-');

  const client = await p.connect();
  try {
    await client.query('BEGIN');

    // Check slug conflict
    const slugCheck = await client.query('SELECT id FROM organizations WHERE slug = $1', [normalizedSlug]);
    if (slugCheck.rows.length > 0) {
      throw new Error(`Organization slug "${normalizedSlug}" is already taken.`);
    }

    // Check email conflict
    const emailCheck = await client.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase().trim()]);
    if (emailCheck.rows.length > 0) {
      throw new Error(`Email address "${email}" is already registered.`);
    }

    const orgId = `org-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const userId = `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const token = generateToken();
    const { hash, salt } = hashPassword(password);

    // 1. Create Organization in PENDING state
    await client.query(
      `INSERT INTO organizations (id, name, slug, status, created_at)
       VALUES ($1, $2, $3, 'PENDING', NOW())`,
      [orgId, orgName.trim(), normalizedSlug]
    );

    // 2. Initialize Organization Workspace
    const initialWorkspaceData = {
      projects: [],
      trashItems: [],
    };
    await client.query(
      `INSERT INTO org_workspaces (org_id, workspace_name, announcement, data, updated_at)
       VALUES ($1, $2, '', $3, NOW())`,
      [orgId, orgName.trim(), initialWorkspaceData]
    );

    // Calculate initials
    const nameParts = adminName.trim().split(/\s+/);
    const initials = (nameParts[0]?.[0] || 'A') + (nameParts[1]?.[0] || 'D').toUpperCase();

    // 3. Create Org Admin User
    const userRes = await client.query(
      `INSERT INTO users (id, org_id, name, email, password_hash, salt, role, title, initials, avatar_color, token, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'ORG_ADMIN', 'Organization Lead', $7, '#006946', $8, NOW())
       RETURNING id, org_id, name, email, role, title, bio, initials, avatar_color, timezone, status_message, status_emoji, default_assign_to_self, token`,
      [userId, orgId, adminName.trim(), email.toLowerCase().trim(), hash, salt, initials, token]
    );

    await client.query('COMMIT');

    const createdUser = userRes.rows[0];
    const organization = {
      id: orgId,
      name: orgName.trim(),
      slug: normalizedSlug,
      status: 'PENDING',
    };
    const sanitizedUser = {
      id: createdUser.id,
      orgId: createdUser.org_id,
      name: createdUser.name,
      email: createdUser.email,
      role: createdUser.role,
      title: createdUser.title,
      bio: createdUser.bio,
      initials: createdUser.initials,
      avatarColor: createdUser.avatar_color,
      timezone: createdUser.timezone,
      statusMessage: createdUser.status_message,
      statusEmoji: createdUser.status_emoji,
      defaultAssignToSelf: Boolean(createdUser.default_assign_to_self),
      organization,
    };
    return {
      user: sanitizedUser,
      organization,
      token,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function loginUser({ email, password }) {
  const p = getPool();
  if (!p) throw new Error('Database pool unavailable');

  const res = await p.query(
    `SELECT u.*, o.name as org_name, o.slug as org_slug, o.status as org_status
     FROM users u
     JOIN organizations o ON u.org_id = o.id
     WHERE LOWER(u.email) = LOWER($1) LIMIT 1`,
    [email.trim()]
  );

  if (res.rows.length === 0) {
    throw new Error('Invalid email or password.');
  }

  const user = res.rows[0];
  const isValid = verifyPassword(password, user.salt, user.password_hash);
  if (!isValid) {
    throw new Error('Invalid email or password.');
  }

  // Issue new token
  const token = generateToken();
  await p.query('UPDATE users SET token = $1 WHERE id = $2', [token, user.id]);

  const sanitizedUser = {
    id: user.id,
    orgId: user.org_id,
    name: user.name,
    email: user.email,
    role: user.role,
    title: user.title,
    bio: user.bio,
    initials: user.initials,
    avatarColor: user.avatar_color,
    timezone: user.timezone,
    statusMessage: user.status_message,
    statusEmoji: user.status_emoji,
    defaultAssignToSelf: Boolean(user.default_assign_to_self),
    organization: {
      id: user.org_id,
      name: user.org_name,
      slug: user.org_slug,
      status: user.org_status, // 'PENDING', 'ACTIVE', 'REJECTED'
    },
  };

  return { user: sanitizedUser, token };
}

export async function getUserByToken(token) {
  if (!token) return null;
  const p = getPool();
  if (!p) return null;

  try {
    const res = await p.query(
      `SELECT u.*, o.name as org_name, o.slug as org_slug, o.status as org_status
       FROM users u
       JOIN organizations o ON u.org_id = o.id
       WHERE u.token = $1 LIMIT 1`,
      [token]
    );

    if (res.rows.length === 0) return null;

    const user = res.rows[0];
    return {
      id: user.id,
      orgId: user.org_id,
      name: user.name,
      email: user.email,
      role: user.role,
      title: user.title,
      bio: user.bio,
      initials: user.initials,
      avatarColor: user.avatar_color,
      timezone: user.timezone,
      statusMessage: user.status_message,
      statusEmoji: user.status_emoji,
      defaultAssignToSelf: Boolean(user.default_assign_to_self),
      organization: {
        id: user.org_id,
        name: user.org_name,
        slug: user.org_slug,
        status: user.org_status,
      },
    };
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// SUPERADMIN METHODS
// -----------------------------------------------------------------------------

export async function listAllOrganizations() {
  const p = getPool();
  if (!p) return [];

  const res = await p.query(`
    SELECT o.*,
      COUNT(u.id) as user_count,
      (SELECT email FROM users WHERE org_id = o.id AND role = 'ORG_ADMIN' LIMIT 1) as admin_email,
      (SELECT name FROM users WHERE org_id = o.id AND role = 'ORG_ADMIN' LIMIT 1) as admin_name
    FROM organizations o
    LEFT JOIN users u ON u.org_id = o.id
    WHERE o.id != 'org-system-superadmin' AND o.slug != 'system'
    GROUP BY o.id
    ORDER BY
      CASE o.status
        WHEN 'PENDING' THEN 0
        WHEN 'ACTIVE' THEN 1
        ELSE 2
      END,
      o.created_at DESC
  `);

  return res.rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    createdAt: row.created_at,
    approvedAt: row.approved_at,
    approvedBy: row.approved_by,
    userCount: Number(row.user_count || 0),
    adminEmail: row.admin_email,
    adminName: row.admin_name,
  }));
}

export async function setOrganizationStatus(orgId, status, approverEmail = 'superadmin') {
  const p = getPool();
  if (!p) throw new Error('Database pool unavailable');

  if (orgId === 'org-system-superadmin') {
    throw new Error('Cannot modify the internal system administration organization.');
  }

  const validStatuses = ['PENDING', 'ACTIVE', 'REJECTED'];
  if (!validStatuses.includes(status)) {
    throw new Error(`Invalid status: ${status}. Must be one of ${validStatuses.join(', ')}`);
  }

  const approvedAt = status === 'ACTIVE' ? 'NOW()' : 'NULL';
  const res = await p.query(
    `UPDATE organizations
     SET status = $1, approved_at = ${approvedAt}, approved_by = $2
     WHERE id = $3
     RETURNING *`,
    [status, approverEmail, orgId]
  );

  if (res.rows.length === 0) {
    throw new Error('Organization not found');
  }

  return res.rows[0];
}

// -----------------------------------------------------------------------------
// ORG-SCOPED WORKSPACE STORAGE
// -----------------------------------------------------------------------------

export async function getOrgMembers(orgId) {
  const p = getPool();
  if (!p || !orgId) return [];

  try {
    const res = await p.query(
      `SELECT id, name, email, role, title, initials, avatar_color
       FROM users
       WHERE org_id = $1 AND role != 'SUPERADMIN'
       ORDER BY created_at ASC`,
      [orgId]
    );
    return res.rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      title: u.title,
      initials: u.initials || (u.name ? u.name.trim().slice(0, 2).toUpperCase() : 'U'),
      color: u.avatar_color || '#006946',
    }));
  } catch {
    return [];
  }
}

export async function getOrgWorkspace(orgId) {
  const p = getPool();
  if (!p) return null;

  try {
    const res = await p.query(
      `SELECT * FROM org_workspaces WHERE org_id = $1 LIMIT 1`,
      [orgId]
    );

    if (res.rows.length > 0) {
      const row = res.rows[0];
      const data = row.data || {};
      return {
        workspaceName: row.workspace_name,
        announcement: row.announcement || '',
        ...(Array.isArray(data.headquarters) ? { headquarters: data.headquarters } : {}),
        ...(Array.isArray(data.checklistTemplates)
          ? { checklistTemplates: data.checklistTemplates }
          : {}),
        globalScheduleEvents: Array.isArray(data.globalScheduleEvents)
          ? data.globalScheduleEvents
          : [],
        projects: Array.isArray(data.projects) ? data.projects : [],
        trashItems: Array.isArray(data.trashItems) ? data.trashItems : [],
      };
    }

    // Default empty if none exists
    return {
      workspaceName: 'Acme Studio',
      announcement: '',
      projects: [],
      trashItems: [],
    };
  } catch {
    return null;
  }
}

export async function saveOrgWorkspace(orgId, workspace) {
  const p = getPool();
  if (!p) return false;

  try {
    const cleanData = {
      ...(Array.isArray(workspace.headquarters) ? { headquarters: workspace.headquarters } : {}),
      ...(Array.isArray(workspace.checklistTemplates)
        ? { checklistTemplates: workspace.checklistTemplates }
        : {}),
      globalScheduleEvents: Array.isArray(workspace.globalScheduleEvents)
        ? workspace.globalScheduleEvents
        : [],
      projects: Array.isArray(workspace.projects) ? workspace.projects : [],
      trashItems: Array.isArray(workspace.trashItems) ? workspace.trashItems : [],
    };

    await p.query(
      `INSERT INTO org_workspaces (org_id, workspace_name, announcement, data, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (org_id) DO UPDATE
       SET workspace_name = EXCLUDED.workspace_name,
           announcement = EXCLUDED.announcement,
           data = EXCLUDED.data,
           updated_at = NOW()`,
      [
        orgId,
        workspace.workspaceName || 'Organization Workspace',
        workspace.announcement || '',
        cleanData,
      ]
    );
    return true;
  } catch (err) {
    console.warn('Failed to save org workspace:', err.message);
    return false;
  }
}

// -----------------------------------------------------------------------------
// USER ROUTINES (HABIT TRACKER) POSTGRESQL PERSISTENCE
// -----------------------------------------------------------------------------

const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

function normalizeScheduledDays(days) {
  if (!Array.isArray(days) || days.length === 0) return [...ALL_WEEKDAYS];
  const unique = Array.from(
    new Set(
      days
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    )
  ).sort((a, b) => a - b);
  return unique.length > 0 ? unique : [...ALL_WEEKDAYS];
}

export async function getUserRoutines(orgId, userId) {
  const p = getPool();
  if (!p) return [];

  try {
    const res = await p.query(
      `SELECT * FROM user_routines
       WHERE org_id = $1 AND user_id = $2
       ORDER BY sort_order ASC, created_at ASC`,
      [orgId, userId]
    );

    return res.rows.map((r, idx) => ({
      id: r.id,
      name: r.name,
      target: r.target,
      categories: Array.isArray(r.categories) ? r.categories : ['morning'],
      dotColor: r.dot_color,
      days: r.days || {},
      scheduledDays: normalizeScheduledDays(r.scheduled_days),
      sortOrder: typeof r.sort_order === 'number' ? r.sort_order : idx,
    }));
  } catch {
    return [];
  }
}

export async function saveUserRoutines(orgId, userId, habitsList) {
  const p = getPool();
  if (!p) return false;

  const client = await p.connect();
  try {
    await client.query('BEGIN');
    // Clear old habits for user
    await client.query(
      `DELETE FROM user_routines WHERE org_id = $1 AND user_id = $2`,
      [orgId, userId]
    );

    // Insert habits preserving explicit drag-and-drop sort_order and weekday schedule
    for (let i = 0; i < habitsList.length; i++) {
      const h = habitsList[i];
      await client.query(
        `INSERT INTO user_routines (
           id, org_id, user_id, name, target, categories, dot_color, days, scheduled_days, sort_order, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())`,
        [
          h.id || `habit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          orgId,
          userId,
          h.name,
          h.target || 'Daily practice',
          JSON.stringify(h.categories || ['morning']),
          h.dotColor || '#006946',
          JSON.stringify(h.days || {}),
          JSON.stringify(normalizeScheduledDays(h.scheduledDays)),
          i,
        ]
      );
    }

    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    console.warn('Failed to save user routines:', err.message);
    return false;
  } finally {
    client.release();
  }
}

// -----------------------------------------------------------------------------
// USER PROFILE UPDATE
// -----------------------------------------------------------------------------

export async function updateUserProfile(userId, profile) {
  const p = getPool();
  if (!p) return null;

  try {
    const res = await p.query(
      `UPDATE users
       SET name = COALESCE($1, name),
           title = COALESCE($2, title),
           bio = COALESCE($3, bio),
           timezone = COALESCE($4, timezone),
           status_message = COALESCE($5, status_message),
           status_emoji = COALESCE($6, status_emoji),
           avatar_color = COALESCE($7, avatar_color),
           initials = COALESCE($8, initials),
           default_assign_to_self = COALESCE($9, default_assign_to_self)
       WHERE id = $10
       RETURNING id, org_id, name, email, role, title, bio, initials, avatar_color, timezone, status_message, status_emoji, default_assign_to_self`,
      [
        profile.name ?? null,
        profile.title ?? null,
        profile.bio ?? null,
        profile.timezone ?? null,
        profile.statusMessage ?? null,
        profile.statusEmoji ?? null,
        profile.color ?? null,
        profile.initials ?? null,
        typeof profile.defaultAssignToSelf === 'boolean' ? profile.defaultAssignToSelf : null,
        userId,
      ]
    );

    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      orgId: row.org_id,
      name: row.name,
      email: row.email,
      role: row.role,
      title: row.title,
      bio: row.bio,
      initials: row.initials,
      avatarColor: row.avatar_color,
      color: row.avatar_color,
      timezone: row.timezone,
      statusMessage: row.status_message,
      statusEmoji: row.status_emoji,
      defaultAssignToSelf: Boolean(row.default_assign_to_self),
    };
  } catch (err) {
    console.warn('Update user profile failed:', err.message);
    return null;
  }
}

// -----------------------------------------------------------------------------
// LEGACY COMPATIBILITY METHODS
// -----------------------------------------------------------------------------

export async function saveWorkspaceToDatabase(workspace) {
  const p = getPool();
  if (!p) return false;
  try {
    await p.query(
      `INSERT INTO taskmanager_workspace (id, data, updated_at)
       VALUES ('default', $1, NOW())
       ON CONFLICT (id) DO UPDATE
       SET data = EXCLUDED.data, updated_at = NOW();`,
      [workspace]
    );
    isConnected = true;
    return true;
  } catch (err) {
    console.warn('Failed to save to local PostgreSQL:', err.message);
    return false;
  }
}

export async function loadWorkspaceFromDatabase() {
  const p = getPool();
  if (!p) return null;
  try {
    const res = await p.query(
      `SELECT data FROM taskmanager_workspace WHERE id = 'default' LIMIT 1;`
    );
    if (res.rows.length > 0 && res.rows[0].data) {
      return res.rows[0].data;
    }
    return null;
  } catch {
    return null;
  }
}

export function isDatabaseConnected() {
  return isConnected;
}
