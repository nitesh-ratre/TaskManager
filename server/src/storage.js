import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveWorkspaceToDatabase, loadWorkspaceFromDatabase } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILES = [
  path.resolve(__dirname, '../../data/workspace.json'),
  path.resolve(__dirname, '../data/workspace.json'),
];

const INITIAL_WORKSPACE = {
  workspaceName: 'Acme Studio',
  userName: 'Alex',
  announcement: '',
  userProfile: {
    id: 'alex',
    name: 'Alex Morgan',
    email: 'alex@acme.studio',
    title: 'Product Lead & Designer',
    bio: '',
    initials: 'AM',
    color: '#1d4e3b',
    timezone: 'America/New_York (GMT-5)',
    statusMessage: '',
    statusEmoji: '🌿',
  },
  trashItems: [],
  projects: [],
};

function ensureDirSync(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function readWorkspace() {
  for (const file of DATA_FILES) {
    ensureDirSync(path.dirname(file));
    if (fs.existsSync(file)) {
      try {
        const raw = fs.readFileSync(file, 'utf-8');
        return JSON.parse(raw);
      } catch (err) {
        console.error('Error reading workspace storage:', err);
      }
    }
  }
  for (const file of DATA_FILES) {
    ensureDirSync(path.dirname(file));
    fs.writeFileSync(file, JSON.stringify(INITIAL_WORKSPACE, null, 2), 'utf-8');
  }
  return INITIAL_WORKSPACE;
}

export function writeWorkspace(data) {
  for (const file of DATA_FILES) {
    ensureDirSync(path.dirname(file));
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
  }
  // Replicate to PostgreSQL if connected
  saveWorkspaceToDatabase(data).catch(() => {});
}

export async function syncFromDatabaseIfAvailable() {
  try {
    const remote = await loadWorkspaceFromDatabase();
    if (remote && Array.isArray(remote.projects)) {
      for (const file of DATA_FILES) {
        ensureDirSync(path.dirname(file));
        fs.writeFileSync(file, JSON.stringify(remote, null, 2), 'utf-8');
      }
      console.log('Synchronized workspace from local PostgreSQL database.');
      return remote;
    }
  } catch (err) {
    console.warn('PostgreSQL initial sync notice:', err.message);
  }
  return null;
}
