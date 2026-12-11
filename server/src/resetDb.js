import { getPool, saveWorkspaceToDatabase, loadWorkspaceFromDatabase } from './db.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const cleanWorkspace = {
  workspaceName: 'ABC',
  userName: 'Nitesh Ratre',
  announcement: '',
  members: [
    {
      id: 'usr-1794943116685-a02703',
      name: 'Nitesh Ratre',
      email: 'rapr.ratrenitesh@gmail.com',
      role: 'ORG_ADMIN',
      title: 'Organization Lead',
      initials: 'NR',
      color: '#006946',
    },
  ],
  userProfile: {
    id: 'usr-1794943116685-a02703',
    name: 'Nitesh Ratre',
    email: 'rapr.ratrenitesh@gmail.com',
    title: 'Organization Lead',
    bio: '',
    initials: 'NR',
    color: '#006946',
    timezone: 'America/New_York (GMT-5)',
    statusMessage: '',
    statusEmoji: '🌿',
    defaultAssignToSelf: false,
  },
  projects: [],
  trashItems: [],
};

async function run() {
  const p = getPool();
  if (!p) {
    console.error('Failed to get database pool');
    process.exit(1);
  }

  console.log('Truncating tables...');
  await p.query('TRUNCATE TABLE taskmanager_projects CASCADE');
  await p.query('TRUNCATE TABLE taskmanager_trash CASCADE');

  console.log('Resetting workspace in database...');
  await saveWorkspaceToDatabase(cleanWorkspace);

  // Update local file storage backup as well
  const dataDir = path.resolve(__dirname, '../data');
  const filePath = path.join(dataDir, 'workspace.json');
  if (fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(cleanWorkspace, null, 2), 'utf-8');
  }

  // Verify
  const loaded = await loadWorkspaceFromDatabase();
  const pCount = await p.query('SELECT count(*) FROM taskmanager_projects');
  const tCount = await p.query('SELECT count(*) FROM taskmanager_trash');

  console.log('=== DB TRUNCATION VERIFICATION ===');
  console.log('Database Projects Table count:', pCount.rows[0].count);
  console.log('Database Trash Table count:', tCount.rows[0].count);
  console.log('Workspace Projects array length:', loaded?.projects?.length);
  console.log('Workspace TrashItems array length:', loaded?.trashItems?.length);
  console.log('Truncation complete: SUCCESS');

  await p.end();
  process.exit(0);
}

run().catch((err) => {
  console.error('Error during db reset:', err);
  process.exit(1);
});
