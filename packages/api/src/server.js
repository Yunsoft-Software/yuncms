import {
  assertDatabaseCompatible,
  assertMaintenanceStartupAllowed,
  closeDatabasePool,
  createCoreServiceRegistry,
  createDatabasePool,
  createFeaturePolicy,
  FeaturesService,
  createJsonLogger,
  createStorageRegistry,
  createSystemAccountability,
  HookEmitter,
  loadConfig,
  loadEnvFileIfPresent,
  LocalStorageDriver,
  MemoryCacheStore,
  RedisCacheStore,
  RedisClient,
  RedisFixedWindowStore,
  S3StorageDriver,
  SchemaCache,
  SmtpMailer,
} from '@yunsoft/yuncms-core';
import { createApp } from './app.js';
import { AiAssistantService } from './ai/service.js';
import { loadOrCreateAiSettingsKey } from './ai/secret-key.js';
import { AiSettingsStore } from './ai/settings-store.js';
import { registerInternalAudit } from './audit-hooks.js';
import { loadExternalAuthConfig } from './external-auth/config.js';
import { ExternalAuthProviderRegistry } from './external-auth/providers.js';
import { loadExtensionRuntime } from './extensions/runtime.js';
import { createMcpRouter } from './mcp.js';
import { McpSettingsStore } from './mcp/settings-store.js';
import { createAiRouter } from './routes/ai.js';
import { createAutomationsRouter } from './routes/automations.js';
import { AiAutomationsService } from './automations/service.js';
import { AiAutomationWorker } from './automations/worker.js';
import { FlowRuntime } from './flows/runtime.js';
import { createAiFlowOperation } from './flows/ai-operation.js';

loadEnvFileIfPresent();
await assertMaintenanceStartupAllowed({ cwd: process.cwd(), env: process.env });
const config = loadConfig();
const featurePolicy = createFeaturePolicy(config.features);
const externalAuthConfig = loadExternalAuthConfig(process.env);
const logger = createJsonLogger({ level: config.logging.level });
const pool = createDatabasePool(config.database);
const storageDrivers = { local: new LocalStorageDriver({ root: config.storage.localRoot }) };
if (config.storage.s3.bucket) {
  storageDrivers.s3 = new S3StorageDriver({
    bucket: config.storage.s3.bucket,
    region: config.storage.s3.region,
    endpoint: config.storage.s3.endpoint ?? undefined,
    accessKeyId: config.storage.s3.accessKeyId ?? undefined,
    secretAccessKey: config.storage.s3.secretAccessKey ?? undefined,
    forcePathStyle: config.storage.s3.forcePathStyle,
  });
}
const storage = createStorageRegistry(storageDrivers);

const redisNeeded = config.cache.store === 'redis'
  || config.server.rateLimit.store === 'redis'
  || config.auth.rateLimit.store === 'redis';
const redisClient = redisNeeded ? new RedisClient({
  url: config.redis.url,
  connectTimeoutMs: config.redis.connectTimeoutMs,
  commandTimeoutMs: config.redis.commandTimeoutMs,
  logger,
}) : null;
const permissionCache = !config.cache.enabled ? null
  : config.cache.store === 'redis'
    ? new RedisCacheStore({ client: redisClient, prefix: config.redis.prefix, namespace: 'permission', ttlMs: config.cache.ttlMs, logger })
    : new MemoryCacheStore({ ttlMs: config.cache.ttlMs, maxEntries: config.cache.maxEntries });
const rateLimitStore = redisClient
  ? new RedisFixedWindowStore({ client: redisClient, prefix: config.redis.prefix, logger })
  : null;

const hasAnyMailConfig = Boolean(config.mail.host || config.mail.from || config.mail.user || config.mail.password);
if (hasAnyMailConfig && (!config.mail.host || !config.mail.from)) {
  throw new Error('SMTP_HOST and SMTP_FROM are both required when SMTP delivery is configured');
}
const mailer = config.mail.host ? new SmtpMailer({
  host: config.mail.host,
  port: config.mail.port,
  secure: config.mail.secure,
  user: config.mail.user,
  password: config.mail.password,
  from: config.mail.from,
}) : null;

let server = null;
let extensionRuntime = null;
let automationWorker = null;
let flowRuntime = null;
let shuttingDown = false;

async function start() {
  await assertDatabaseCompatible(pool);
  const aiKey = await loadOrCreateAiSettingsKey();
  const aiSettingsStore = new AiSettingsStore({ database: pool, key: aiKey.key });
  if (aiKey.created) logger.info('YunCMS AI settings encryption key created');

  if (redisClient) {
    try {
      await redisClient.connect();
      if (!await redisClient.ping()) throw new Error('Unexpected Redis ping result');
      logger.info('YunCMS shared Redis connected', { prefix: config.redis.prefix });
    } catch (error) {
      if (config.redis.required) throw error;
      logger.warn('YunCMS Redis unavailable at startup; safe fallbacks remain active', { code: error?.code ?? null });
    }
  }

  const serviceRegistry = createCoreServiceRegistry();
  const services = serviceRegistry.toObject();
  const schemaCache = new SchemaCache();
  const emitter = new HookEmitter({ logger });
  const externalAuthRegistry = new ExternalAuthProviderRegistry({
    config: externalAuthConfig,
    publicUrl: config.auth.publicUrl,
    database: pool,
    logger,
  });
  const aiAssistant = new AiAssistantService({ assertFeature: (name, context) => new FeaturesService({ database: context?.database ?? pool, accountability: context?.accountability ?? createSystemAccountability(), featurePolicy }).assertEnabled(name), settingsStore: aiSettingsStore, logger, emitter,
    providerObservationsEnabled: config.ai?.providerObservationsEnabled });
  const aiRouter = createAiRouter({ assistant: aiAssistant, settingsStore: aiSettingsStore });
  const mcpSettingsStore = new McpSettingsStore({ database: pool });
  mailer?.setEmitter(emitter);
  registerInternalAudit({ emitter, services, database: pool, logger, enabled: config.audit.enabled });
  const automationOptions = { featurePolicy, assistant: aiAssistant, settingsStore: aiSettingsStore, schemaCache };
  const automations = new AiAutomationsService({ ...automationOptions, database: pool,
    accountability: createSystemAccountability(), services, emitter, storage, logger });
  for (const event of ['items.create', 'items.update']) {
    emitter.registerAction(event, (payload, context) => automations.enqueue(event, payload, context), { extensionId: 'core.ai-automations' });
  }
  automationWorker = new AiAutomationWorker(automations);
  const automationsRouter = createAutomationsRouter({ ...automationOptions, flowOptions: { operations: new Map([['ai', createAiFlowOperation(automationOptions)]]), admissionRequired: config.flows.admissionRequired } });
  const flowsOptions = {
    featurePolicy,
    operations: new Map([['ai', createAiFlowOperation(automationOptions)]]),
    admissionRequired: config.flows.admissionRequired,
    schemaCache, mailer, requestHosts: config.flows.requestHosts, scripts: config.flows.scripts,
    flowEnv: Object.fromEntries(config.flows.envAllowList.filter(key => process.env[key] !== undefined).map(key => [key, process.env[key]])),
  };
  flowRuntime = new FlowRuntime({ database: pool, services, emitter, storage, logger, mailer, ...flowsOptions }).registerHooks();
  const mcpRouter = createMcpRouter({ settingsStore: mcpSettingsStore, logger, automationOptions });

  extensionRuntime = await loadExtensionRuntime({
    services,
    database: pool,
    schemaCache,
    emitter,
    storage,
    logger,
    env: process.env,
    authConfig: config.auth,
  });

  const app = createApp({
    pool,
    config,
    logger,
    serviceRegistry,
    schemaCache,
    permissionCache,
    emitter,
    storage,
    mailer,
    rateLimitStore,
    redisClient,
    externalAuthRegistry,
    endpointExtensions: extensionRuntime.endpointExtensions,
    aiRouter,
    automationsRouter,
    flowsOptions,
    mcpRouter,
  });

  await extensionRuntime.init('app.beforeStart');
  server = await new Promise((resolve, reject) => {
    const listeningServer = app.listen(config.server.port, config.server.host, (error) => {
      if (error) {
        reject(error);
        return;
      }
      logger.info('YunCMS API listening', { host: config.server.host, port: config.server.port });
      resolve(listeningServer);
    });
    listeningServer.once('error', reject);
  });
  await extensionRuntime.init('app.afterStart');
  extensionRuntime.startSchedules();
  automationWorker.start();
  flowRuntime.start();
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('YunCMS API shutting down', { signal });
  const forceExit = setTimeout(() => {
    logger.error('Graceful shutdown timed out', { signal });
    process.exit(1);
  }, 10_000);
  forceExit.unref();
  await automationWorker?.stop();
  await flowRuntime?.stop();

  const schedulesStopped = await extensionRuntime?.stopSchedules({ timeoutMs: 5_000 }).catch(() => false);
  if (schedulesStopped === false) {
    logger.warn('YunCMS extension jobs exceeded graceful shutdown budget', { signal });
  }
  await extensionRuntime?.init('app.beforeStop').catch((error) => {
    logger.error('YunCMS extension beforeStop hook failed', { code: error?.code ?? null });
  });
  if (server) await new Promise((resolve) => server.close(resolve));
  await redisClient?.close().catch(() => {});
  await closeDatabasePool(pool);
  await extensionRuntime?.init('app.afterStop').catch(() => {});
  clearTimeout(forceExit);
  logger.info('YunCMS API shutdown complete', { signal });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    shutdown(signal)
      .then(() => process.exit(0))
      .catch((error) => {
        logger.error('Graceful shutdown failed', { signal, error });
        process.exit(1);
      });
  });
}

start().catch(async (error) => {
  logger.error('YunCMS API failed to start', { code: error?.code, error });
  await shutdown('startup-failure').catch((cleanupError) => {
    logger.error('YunCMS API startup cleanup failed', { code: cleanupError?.code, error: cleanupError });
  });
  process.exit(1);
});
