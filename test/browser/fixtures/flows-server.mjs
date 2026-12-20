import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createWriteStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import express from 'express';
import {
  bootstrapDatabase, CollectionsService, createCoreServiceRegistry, createDatabasePool, createStorageRegistry,
  createSystemAccountability, FieldsService, HookEmitter, ItemsService, loadConfig, LocalStorageDriver,
  PermissionsService, RolesService, SchemaCache, UsersService, SmtpMailer, createJsonLogger, withAdvisoryLock,
} from '@yunsoft/yuncms-core';
import { createApp } from '../../../packages/api/src/app.js';
import { registerInternalAudit } from '../../../packages/api/src/audit-hooks.js';
import { loadExtensionRuntime } from '../../../packages/api/src/extensions/runtime.js';
import { createAiFlowOperation } from '../../../packages/api/src/flows/ai-operation.js';
import { FlowRuntime } from '../../../packages/api/src/flows/runtime.js';
import { startFlowNetwork } from '../../helpers/flow-network.mjs';
import { createHash, generateKeyPairSync, sign, randomBytes } from 'node:crypto';
import { ExtensionError } from '@yunsoft/yuncms-extensions-sdk';
import { AiAssistantService } from '../../../packages/api/src/ai/service.js';
import { AiSettingsStore } from '../../../packages/api/src/ai/settings-store.js';
import { AiAutomationsService } from '../../../packages/api/src/automations/service.js';
import { AiAutomationWorker } from '../../../packages/api/src/automations/worker.js';
import { createAiRouter } from '../../../packages/api/src/routes/ai.js';
import { createAutomationsRouter } from '../../../packages/api/src/routes/automations.js';
import { createMcpRouter } from '../../../packages/api/src/mcp.js';
import { McpSettingsStore } from '../../../packages/api/src/mcp/settings-store.js';

if (process.env.YUNCMS_TEST_MYSQL !== '1' || process.env.YUNCMS_TEST_DB_ALLOW_DESTRUCTIVE !== '1') throw Error('Browser acceptance requires an explicitly authorized disposable MySQL database');
const licenseKeys = generateKeyPairSync('ed25519');
const offerHits = [];
const offerServer = createServer((req, res) => {
  offerHits.push({ method: req.method, url: req.url, referer: req.headers.referer ?? null });
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><html><head><title>Yunsoft Local Premium Offer</title></head><body><h1>3-Month Premium Offer</h1><p>Verified email subscription target.</p></body></html>');
});
await new Promise(resolve => offerServer.listen(0, '127.0.0.1', resolve));
const localOfferUrl = `http://127.0.0.1:${offerServer.address().port}/premium-offer`;
const config = loadConfig({ ...process.env, AUTH_PUBLIC_URL: `http://127.0.0.1:${Number(process.env.YUNCMS_BROWSER_PORT ?? 34074)}`, YUNCMS_PUBLIC_URL: 'https://browser.example.test', YUNCMS_LICENSE_DOMAIN: '', YUNCMS_PREMIUM_OFFER_URL: process.env.YUNCMS_PREMIUM_OFFER_URL ?? localOfferUrl, AUTH_TOTP_KEY: process.env.AUTH_TOTP_KEY || randomBytes(32).toString('hex'), API_RATE_LIMIT_ENABLED: '0', AUTH_LOGIN_RATE_MAX: '200', AUTH_ACTION_RATE_MAX: '200', PRESSURE_LIMIT_ENABLED: '0', FLOWS_SCRIPTS_ENABLED: '1' });
if (!/(test|ci|dev)/i.test(config.database.database)) throw Error('Browser fixture requires a disposable test/ci/dev database');
config.features = { ...config.features, publicKey: licenseKeys.publicKey.export({ type: 'spki', format: 'pem' }) };
const pool = createDatabasePool({ ...config.database, connectionLimit: 5 }), accountability = createSystemAccountability();
const root = await mkdtemp(join(tmpdir(), 'yuncms-flows-browser-'));
const logPath = join(root, 'server.jsonl'), logStream = createWriteStream(logPath, { flags: 'a' });
const cache = new SchemaCache({ versionCheckTtlMs: 0 }), logger = createJsonLogger({ output: logStream, errorOutput: logStream });
const emitter = new HookEmitter({ logger }), services = createCoreServiceRegistry().toObject();
registerInternalAudit({ emitter, services, database: pool, logger, enabled: config.audit.enabled });
const storage = createStorageRegistry({ local: new LocalStorageDriver({ root }) });
const basic = { database: pool, accountability }, roleIds = [], userIds = [];
const collection = 'browser_flow_records';
let server, runtime, network, automationWorker, extensionRuntime, priorLicense, priorFeatures;
const aiAdmissionEvents = [];
let allowAiGeneration = false;
async function close() {
  await extensionRuntime?.stopSchedules();
  await automationWorker?.stop();
  await runtime?.stop();
  if (server) await new Promise(resolve => server.close(resolve));
  await new Promise(resolve => offerServer.close(resolve));
  await network?.close();
  for (const id of userIds) await pool.query('DELETE FROM yuncms_flows WHERE user_created = ?', [id]);
  for (const id of userIds) await pool.query('DELETE FROM yuncms_ai_automations WHERE run_as = ?', [id]);
  await pool.query(`DROP TABLE IF EXISTS \`${collection}\``);
  await pool.query('DELETE FROM yuncms_collections WHERE collection = ?', [collection]);
  for (const id of userIds) await pool.query('DELETE FROM yuncms_users WHERE id = ?', [id]);
  for (const id of roleIds) { await pool.query('DELETE FROM yuncms_permissions WHERE role = ?', [id]); await pool.query('DELETE FROM yuncms_roles WHERE id = ?', [id]); }
  if (priorLicense) {
    await pool.query('DELETE FROM yuncms_license_state');
    for (const row of priorLicense) await pool.query('INSERT INTO yuncms_license_state (id, token, updated_by, updated_at) VALUES (?, ?, ?, ?)', [row.id, row.token, row.updated_by, row.updated_at]);
  }
  if (priorFeatures) {
    await pool.query('DELETE FROM yuncms_feature_settings');
    for (const row of priorFeatures) await pool.query('INSERT INTO yuncms_feature_settings (feature, enabled, updated_by, updated_at) VALUES (?, ?, ?, ?)', [row.feature, row.enabled, row.updated_by, row.updated_at]);
  }
  await pool.end(); await new Promise(resolve => logStream.end(resolve)); await rm(root, { recursive: true, force: true });
}
try {
  await bootstrapDatabase(pool);
  [priorLicense] = await pool.query('SELECT * FROM yuncms_license_state');
  [priorFeatures] = await pool.query('SELECT * FROM yuncms_feature_settings');
  await new CollectionsService(basic).createOne({ collection });
  await new FieldsService(basic).createOne(collection, { field: 'title', type: 'string' });
  await new FieldsService(basic).createOne(collection, { field: 'status', type: 'string' });
  const adminRole = await new RolesService(basic).createOne({ name: 'Browser flow administrator', admin: true }); roleIds.push(adminRole.id);
  const staffRole = await new RolesService(basic).createOne({ name: 'Browser flow staff' }); roleIds.push(staffRole.id);
  const readerRole = await new RolesService(basic).createOne({ name: 'Browser content reader' }); roleIds.push(readerRole.id);
  const writerRole = await new RolesService(basic).createOne({ name: 'Browser content writer' }); roleIds.push(writerRole.id);
  const filteredRole = await new RolesService(basic).createOne({ name: 'Browser filtered writer' }); roleIds.push(filteredRole.id);
  const flowViewerRole = await new RolesService(basic).createOne({ name: 'Browser flow viewer' }); roleIds.push(flowViewerRole.id);
  for (const [email, role] of [['flows-admin@example.test', adminRole.id], ['flows-staff@example.test', staffRole.id], ['content-reader@example.test', readerRole.id], ['content-writer@example.test', writerRole.id], ['content-filtered@example.test', filteredRole.id], ['flows-viewer@example.test', flowViewerRole.id]]) {
    userIds.push((await new UsersService(basic).createOne({ email, role, password: 'Browser-flow-fixture-123!' })).id);
  }
  const schema = await cache.get(pool);
  // Default-deny real extension policy. Only the administrator fixture endpoint
  // can enable a bounded real-provider browser acceptance scenario.
  emitter.registerFilter('ai.provider.before', (payload, context) => {
    aiAdmissionEvents.push({ call_id: payload.call_id, user: context.accountability.user,
      admin: context.accountability.admin, requestId: context.requestId });
    if (!allowAiGeneration) throw new ExtensionError('AI_TOKENS_EXHAUSTED', 'AI capacity exhausted', { status: 402 });
    return payload;
  });
  const settingsStore = new AiSettingsStore({ database: pool, key: randomBytes(32) });
  await settingsStore.update({ enabled: true, writes_enabled: true, api_key: 'disposable-invalid-key',
    base_url: 'https://invalid.invalid/v1', model: 'unused' });
  const assistant = new AiAssistantService({ settingsStore, emitter, logger,
    providerObservationsEnabled: config.ai.providerObservationsEnabled });
  const automationOptions = { assistant, settingsStore, schemaCache: cache };
  const automations = new AiAutomationsService({ ...automationOptions, ...basic, services, emitter, logger });
  for (const event of ['items.create', 'items.update']) emitter.registerAction(event,
    (payload, context) => automations.enqueue(event, payload, context));
  automationWorker = new AiAutomationWorker(automations);
  await new PermissionsService({ ...basic, schema }).createOne({ role: flowViewerRole.id, collection: 'yuncms_flows', action: 'read', filter: { name: { _starts_with: 'Delegated browser ' } } });
  for (const action of ['read', 'update']) await new PermissionsService({ ...basic, schema }).createOne({ role: staffRole.id, collection, action, fields: ['id', 'title', 'status'] });
  for (const [role, actions] of [[readerRole.id, ['read']], [writerRole.id, ['read', 'create', 'update', 'delete']], [filteredRole.id, ['read', 'update', 'delete']]]) {
    for (const action of actions) await new PermissionsService({ ...basic, schema }).createOne({ role, collection, action, fields: role === filteredRole.id && action === 'update' ? ['status'] : ['id', 'title', 'status'], ...(role === filteredRole.id && ['update', 'delete'].includes(action) ? { filter: { status: { _neq: 'locked' } } } : {}) });
  }
  await new ItemsService(collection, { ...basic, schema }).createOne({ title: 'Documentation article', status: 'draft' });
  network = await startFlowNetwork();
  const mailer = new SmtpMailer({ host: '127.0.0.1', port: network.smtpPort, from: 'flows@example.test', emitter });
  const flowsOptions = { operations: new Map([['ai', createAiFlowOperation(automationOptions)]]), scripts: config.flows.scripts, requestHosts: ['localhost'], flowEnv: { TEST_PUBLIC_VALUE: 'visible' } };
  runtime = new FlowRuntime({ database: pool, schemaCache: cache, services, emitter, storage, logger, mailer, ...flowsOptions }).registerHooks();
  const fixture = express.Router();
  fixture.use((req, _res, next) => { if (!req.accountability.admin) throw Object.assign(new Error('Fixture management requires administrator access'), { code: 'FORBIDDEN' }); next(); });
  fixture.get('/', (_req, res) => res.json({ data: { httpsUrl: network.httpsUrl, untrustedUrl: network.untrustedUrl, requests: network.requests, messages: network.messages, aiAdmissionEvents } }));
  fixture.post('/network/release/:name', (req, res) => { network.releaseGate(req.params.name); res.status(204).end(); });
  fixture.post('/ai/allow', async (_req, res) => {
    if (!process.env.YUNCMS_TEST_REAL_PROVIDER_FILE) throw Error('Real provider file is required for browser AI acceptance');
    const provider = JSON.parse(await readFile(process.env.YUNCMS_TEST_REAL_PROVIDER_FILE, 'utf8'));
    await settingsStore.update({ enabled: true, writes_enabled: true,
      api_key: provider.OPENROUTER_API_KEY || provider.OPENROUTER_KEY || provider.AI_API_KEY,
      model: provider.AI_CHAT_MODEL, base_url: provider.OPENROUTER_BASE_URL || provider.AI_BASE_URL,
      provider: provider.AI_PROVIDER_ROUTING ?? null });
    allowAiGeneration = true; res.status(204).end();
  });
  fixture.post('/features/reset', async (_req, res) => {
    await pool.query('DELETE FROM yuncms_license_state');
    await pool.query('DELETE FROM yuncms_feature_settings');
    offerHits.length = 0;
    res.status(204).end();
  });
  fixture.get('/features/offer-probe', (_req, res) => {
    res.json({ data: { url: localOfferUrl, hits: [...offerHits] } });
  });
  fixture.post('/features/license-token', (req, res) => {
    const now = Math.floor(Date.now() / 1000);
    const patch = req.body && typeof req.body === 'object' ? req.body : {};
    const header = Buffer.from(JSON.stringify({ alg: 'EdDSA', crv: 'Ed25519', typ: 'YUNSOFT-ENTITLEMENT+JWT',
      kid: createHash('sha256').update(licenseKeys.publicKey.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16) })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ iss: 'yunsoft-commerce', sub: 'browser-disposable-license', productCode: 'yuncms_premium',
      status: 'active', billingModel: 'one_time_perpetual', iat: now, nbf: now - 1, exp: null,
      allowedHosts: ['browser.example.test'], capabilities: { contentHistory: true }, ...patch })).toString('base64url');
    res.json({ data: `${header}.${payload}.${sign(null, Buffer.from(`${header}.${payload}`), licenseKeys.privateKey).toString('base64url')}` });
  });
  fixture.post('/ai/deny', (_req, res) => { allowAiGeneration = false; res.status(204).end(); });
  // Exercise the real lifecycle, without replacing the queue, services or clock.
  // Re-register native admission hooks while the actual polling worker is stopped.
  fixture.post('/worker/pause', async (_req, res) => { await runtime.stop(); runtime.registerHooks(); res.status(204).end(); });
  fixture.post('/worker/resume', (_req, res) => { runtime.start(); res.status(204).end(); });
  fixture.get('/logs', async (_req, res) => {
    await new Promise(resolve => logStream.write('', resolve));
    res.json({ data: (await readFile(logPath, 'utf8')).split('\n').filter(Boolean).map(line => JSON.parse(line)) });
  });
  const totpProbeDir = join(root, 'extensions', 'totp-probe');
  await mkdir(totpProbeDir, { recursive: true });
  await writeFile(join(totpProbeDir, 'package.json'), JSON.stringify({
    name: 'totp-probe', type: 'module', yuncms: { id: 'totp-probe', type: 'endpoint', entry: './index.js' },
  }));
  const coreEntryUrl = new URL('../../../packages/core/src/index.js', import.meta.url).href;
  await writeFile(join(totpProbeDir, 'index.js'), `import { withAdvisoryLock, databaseAdvisoryLockName } from ${JSON.stringify(coreEntryUrl)};
  export default {
    __yuncms_extension__: true, type: 'endpoint',
    register(router, context) {
      router.get('/tfa', async (req, res) => {
        const data = await withAdvisoryLock(context.database, 'browser-totp-probe-lock', async (conn) => {
          const opts = await context.serviceOptions(req);
          const status = await new context.services.TotpService(opts).status();
          return { ...status, reusedLockConnection: opts.database === conn };
        });
        let lostConnection;
        await withAdvisoryLock(context.database, 'browser-totp-unlock-failure', async conn => {
          lostConnection = conn;
          const name = databaseAdvisoryLockName(conn.connection.config.database, 'browser-totp-unlock-failure');
          // Real ownership loss: release in MySQL before the lock helper performs its cleanup.
          await conn.query('SELECT RELEASE_LOCK(?)', [name]);
        });
        let unlockFailureDestroyed = false;
        try { await lostConnection.query('SELECT 1'); } catch { unlockFailureDestroyed = true; }
        res.json({ data: { ...data, unlockFailureDestroyed } });
      });
      router.post('/login', async (req, res) => {
        const opts = await context.serviceOptions(req);
        res.json({ data: await new context.services.AuthService(opts).login({ email: req.body?.email, password: req.body?.password, ip: req.ip ?? null, userAgent: req.get('user-agent') ?? null }) });
      });
    },
  };\n`);
  const schedProbeDir = join(root, 'extensions', 'sched-probe');
  await mkdir(schedProbeDir, { recursive: true });
  await writeFile(join(schedProbeDir, 'package.json'), JSON.stringify({
    name: 'sched-probe', type: 'module', yuncms: { id: 'sched-probe', type: 'hook', entry: './index.js' },
  }));
  await writeFile(join(schedProbeDir, 'index.js'), `export default {
    __yuncms_extension__: true, type: 'hook',
    register({ schedule }) {
      for (const id of ['browser-singleton-a', 'browser-singleton-b']) {
        schedule('* * * * *', async ({ serviceOptions, database, pool }) => {
          const opts = await serviceOptions();
          if (opts.database !== database || database === pool) throw new Error('singleton schedule must reuse lock connection');
          await opts.database.query('SELECT 1');
        }, { id, mode: 'singleton', overlap: 'skip', accountability: 'system' });
      }
    },
  };\n`);
  extensionRuntime = await loadExtensionRuntime({
    rootDir: root, includeDependencies: false, services, database: pool, schemaCache: cache, emitter, storage, logger,
    env: process.env, authConfig: config.auth,
  });
  const app = createApp({ pool, config, studioRoot: process.env.YUNCMS_BROWSER_STUDIO_ROOT || undefined, schemaCache: cache, storage, emitter, logger, mailer, flowsOptions,
    mcpRouter: createMcpRouter({ settingsStore: new McpSettingsStore({ database: pool }), logger }),
    aiRouter: createAiRouter({ assistant, settingsStore }), automationsRouter: createAutomationsRouter({ ...automationOptions, flowOptions: flowsOptions }),
    endpointExtensions: [...extensionRuntime.endpointExtensions, { id: 'flow-fixture', router: fixture }] });
  server = await new Promise(resolve => { const instance = app.listen(Number(process.env.YUNCMS_BROWSER_PORT ?? 34074), '127.0.0.1', () => resolve(instance)); });
  extensionRuntime.startSchedules();
  runtime.start();
  automationWorker.start();
  process.stdout.write('Disposable native Flow browser server ready.\n');
} catch (error) { await close(); throw error; }
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { if (stopping) return; stopping = true; await close(); process.exit(0); });
