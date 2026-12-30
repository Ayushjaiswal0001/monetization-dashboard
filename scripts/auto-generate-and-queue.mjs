// DISABLED 2026-12-31: legacy blue-box Shorts generator (drawtext captions +
// placeholder sine audio) replaced by pipeline/shorts-v2 +
// scripts/shorts-v2-queue.mjs. Hard-fail so no workflow/cron/manual run can
// queue a placeholder Short again. See docs/SHORTS-V2-INTEGRATION.md.
throw new Error(
  'auto-generate-and-queue short generation is disabled. ' +
  'Use: node scripts/shorts-v2-queue.mjs --scene pipeline/shorts-v2/scenes/<scene>.json --private-test'
);
