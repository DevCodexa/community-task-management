import 'dotenv/config';
import cron from 'node-cron';
import { processEmailQueue } from './worker';
import { processGeneralEmailQueue } from './generalQueueWorker';
import { generalQueueEnabled } from './queueOwnership';

function logRaw(message: string): void {
  console.log('[EmailWorker] ' + message);
}

process.on('unhandledRejection', () => {
  logRaw('Unhandled rejection; inspect worker state.');
});

process.on('uncaughtException', () => {
  logRaw('Uncaught exception; inspect worker state.');
});

let processing = false;

async function processAllQueues(): Promise<void> {
  if (processing) {
    logRaw('Previous queue cycle is still running; overlapping cycle skipped.');
    return;
  }
  processing = true;
  try {
    // Keep speaker queue failures isolated from general transactional mail.
    try {
      await processEmailQueue();
    } catch {
      logRaw('Speaker queue cycle failed.');
    }

    // NotifyFlow owns the shared general queue. A standalone operator must
    // explicitly opt in only after stopping the other consumer.
    if (generalQueueEnabled(process.env.GENERAL_QUEUE_ENABLED)) {
      try {
        await processGeneralEmailQueue();
      } catch {
        logRaw('General queue cycle failed.');
      }
    }
  } finally {
    processing = false;
  }
}

async function start(): Promise<void> {
  console.log('[EmailWorker] Servis başlatıldı. Cron: her 5 dakikada bir.');
  if (!generalQueueEnabled(process.env.GENERAL_QUEUE_ENABLED)) logRaw('General queue disabled; NotifyFlow owns delivery.');
  await processAllQueues();

  cron.schedule('*/5 * * * *', async () => {
    await processAllQueues();
  });
}

void start();
