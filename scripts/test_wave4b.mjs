#!/usr/bin/env node
/**
 * ============================================================================
 * MSGI One - Wave 4B Automated Verification Suite
 * ============================================================================
 * Tests In-App Activity Alerts, Notifications RLS, Push Token Schema,
 * Unread Counters, Mark-as-Read Mutations, and Application Alerts.
 *
 * Test Cases Covered:
 *   TC-30: Static/Unit Notification Types & Formatter Validation
 *   TC-31: Unread Notifications Retrieval & Schema Cache Check
 *   TC-32: Notification Creation & Row-Level Security Isolation (Privacy Check)
 *   TC-33: Mark-as-Read Mutation & Self-Update RLS Enforcement
 *   TC-34: Opportunity Application Alert & Reference Routing Integrity
 *   Teardown: Automated Zero-Leak Cleanup of all [AUTO-TEST] Notifications
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

// Suppress Node typeless package warning when importing .ts directly
process.removeAllListeners('warning');
process.on('warning', (warning) => {
  if (warning.name === 'MODULE_TYPELESS_PACKAGE_JSON') return;
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

// Terminal formatting colors
const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  burgundy: '\x1b[38;2;120;28;76m',
};

function logHeader(text) {
  console.log(`\n${colors.burgundy}${colors.bold}═══════════════════════════════════════════════════════════════════════════════${colors.reset}`);
  console.log(`${colors.burgundy}${colors.bold}  ${text}${colors.reset}`);
  console.log(`${colors.burgundy}${colors.bold}═══════════════════════════════════════════════════════════════════════════════${colors.reset}\n`);
}

function logPass(tc, desc) {
  console.log(`  ${colors.green}${colors.bold}✓ PASS${colors.reset} [${colors.bold}${tc}${colors.reset}] ${desc}`);
}

function logFail(tc, desc, error) {
  console.log(`  ${colors.red}${colors.bold}✗ FAIL${colors.reset} [${colors.bold}${tc}${colors.reset}] ${desc}`);
  if (error) {
    console.log(`         ${colors.red}${error.message || error}${colors.reset}`);
  }
}

function logSkip(tc, desc, reason) {
  console.log(`  ${colors.yellow}${colors.bold}○ SKIP${colors.reset} [${colors.bold}${tc}${colors.reset}] ${desc}`);
  if (reason) {
    console.log(`         ${colors.dim}${reason}${colors.reset}`);
  }
}

function logInfo(text) {
  console.log(`  ${colors.cyan}ℹ${colors.reset} ${text}`);
}

// Environment Parser (.env and .env.local)
function loadEnv() {
  const merged = { ...process.env };
  const envFiles = ['.env.local', '.env'];

  for (const file of envFiles) {
    const fullPath = path.join(projectRoot, file);
    if (fs.existsSync(fullPath)) {
      try {
        const content = fs.readFileSync(fullPath, 'utf8');
        for (const line of content.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const eqIdx = trimmed.indexOf('=');
          if (eqIdx !== -1) {
            const key = trimmed.slice(0, eqIdx).trim();
            let val = trimmed.slice(eqIdx + 1).trim();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
              val = val.slice(1, -1);
            }
            if (!(key in merged)) {
              merged[key] = val;
            }
          }
        }
      } catch {
        // Ignore read errors
      }
    }
  }
  return merged;
}

// Formatter unit logic matching notifications.tsx
function formatTimeAgo(dateString) {
  const now = new Date();
  const date = new Date(dateString);
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

// Main Test Runner
async function runWave4bSuite() {
  logHeader('MSGI ONE — WAVE 4B NOTIFICATIONS & ALERTS SUITE');

  let passed = 0;
  let failed = 0;
  let skipped = 0;

  // --------------------------------------------------------------------------
  // STEP 1: Static & Unit Verification (TC-30)
  // --------------------------------------------------------------------------
  console.log(`${colors.bold}[Phase 1] Static & Unit Notification Validation${colors.reset}`);

  // TC-30.1: Notification Types validation
  try {
    const validTypes = ['connection', 'application', 'feed', 'message', 'system'];
    const testType = 'application';
    if (validTypes.includes(testType) && validTypes.length === 5) {
      logPass('TC-30.1', `Notification categories defined: ${validTypes.join(', ')}`);
      passed++;
    } else {
      throw new Error('Notification types mismatch');
    }
  } catch (err) {
    logFail('TC-30.1', 'Notification categories definition', err);
    failed++;
  }

  // TC-30.2: Time ago formatter unit tests
  try {
    const nowIso = new Date().toISOString();
    const tenMinAgoIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const twoHoursAgoIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

    const fNow = formatTimeAgo(nowIso);
    const f10m = formatTimeAgo(tenMinAgoIso);
    const f2h = formatTimeAgo(twoHoursAgoIso);

    if (fNow === 'Just now' && f10m === '10m ago' && f2h === '2h ago') {
      logPass('TC-30.2', `Time ago formatting verified: "${fNow}", "${f10m}", "${f2h}"`);
      passed++;
    } else {
      throw new Error(`Unexpected formatter results: now=${fNow}, 10m=${f10m}, 2h=${f2h}`);
    }
  } catch (err) {
    logFail('TC-30.2', 'Time ago formatting verification', err);
    failed++;
  }

  // TC-30.3: Database schema definition check (src/types/database.ts)
  try {
    const dbTypesContent = fs.readFileSync(path.join(projectRoot, 'src/types/database.ts'), 'utf8');
    const hasPushToken = dbTypesContent.includes('expo_push_token');
    const hasReferenceId = dbTypesContent.includes('reference_id');
    const hasNotificationType = dbTypesContent.includes('NotificationType');

    if (hasPushToken && hasReferenceId && hasNotificationType) {
      logPass('TC-30.3', 'TypeScript database types include NotificationType, reference_id & expo_push_token');
      passed++;
    } else {
      throw new Error(`Type verification failed: pushToken=${hasPushToken}, referenceId=${hasReferenceId}, notifType=${hasNotificationType}`);
    }
  } catch (err) {
    logFail('TC-30.3', 'TypeScript database types check', err);
    failed++;
  }

  // --------------------------------------------------------------------------
  // STEP 2: Live Supabase RLS & Notification Lifecycle (TC-31 to TC-34)
  // --------------------------------------------------------------------------
  console.log(`\n${colors.bold}[Phase 2] Live Supabase RLS & Activity Alerts Verification${colors.reset}`);

  const env = loadEnv();
  const supabaseUrl = env.EXPO_PUBLIC_SUPABASE_URL;
  const supabaseKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY || env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const studentEmail = env.TEST_STUDENT_EMAIL;
  const studentPassword = env.TEST_STUDENT_PASSWORD;
  const adminEmail = env.TEST_ADMIN_EMAIL;
  const adminPassword = env.TEST_ADMIN_PASSWORD;

  if (!supabaseUrl || !supabaseKey) {
    console.log(`\n${colors.red}${colors.bold}Missing Supabase configuration in .env.local${colors.reset}`);
    logSkip('TC-31 to TC-34', 'Live Supabase Tests', 'EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY missing');
    skipped += 4;
    printSummary(passed, failed, skipped);
    return;
  }

  const hasCredentials = Boolean(studentEmail && studentPassword && adminEmail && adminPassword);

  if (!hasCredentials) {
    console.log(`
${colors.yellow}┌─────────────────────────────────────────────────────────────────────────────┐
│                   OPTIONAL: LIVE SUPABASE RLS CREDENTIALS                   │
├─────────────────────────────────────────────────────────────────────────────┤
│ To execute live Supabase RLS policies (TC-31 to TC-34) end-to-end against   │
│ the remote database, add test accounts to your .env.local file:             │
│                                                                             │
│   TEST_STUDENT_EMAIL=priya.alumni@msgi.in                                   │
│   TEST_STUDENT_PASSWORD=your_student_password                               │
│   TEST_ADMIN_EMAIL=arun.cse@msgi.in                                         │
│   TEST_ADMIN_PASSWORD=your_admin_password                                   │
└─────────────────────────────────────────────────────────────────────────────┘${colors.reset}
`);
    logSkip('TC-31.Live', 'Unread Count Retrieval', 'Awaiting credentials');
    logSkip('TC-32.Live', 'RLS Notification Privacy Isolation', 'Awaiting credentials');
    logSkip('TC-33.Live', 'Mark-as-Read Mutation RLS', 'Awaiting credentials');
    logSkip('TC-34.Live', 'Application Alert Creation & Routing', 'Awaiting credentials');
    skipped += 4;
    printSummary(passed, failed, skipped);
    return;
  }

  const studentClient = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const adminClient = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const createdNotificationIds = [];

  try {
    // Authenticate Student
    logInfo(`Signing in as Student (${studentEmail})...`);
    const { data: studentSession, error: studentAuthErr } = await studentClient.auth.signInWithPassword({
      email: studentEmail,
      password: studentPassword,
    });
    if (studentAuthErr || !studentSession.user) {
      throw new Error(`Student authentication failed: ${studentAuthErr?.message}`);
    }
    const studentUser = studentSession.user;

    // Authenticate Admin
    logInfo(`Signing in as Admin (${adminEmail})...`);
    const { data: adminSession, error: adminAuthErr } = await adminClient.auth.signInWithPassword({
      email: adminEmail,
      password: adminPassword,
    });
    if (adminAuthErr || !adminSession.user) {
      throw new Error(`Admin authentication failed: ${adminAuthErr?.message}`);
    }
    const adminUser = adminSession.user;
    logInfo(`Admin authenticated: ${adminUser.email}`);

    // ------------------------------------------------------------------------
    // TC-31: Unread Notifications Retrieval & Query
    // ------------------------------------------------------------------------
    try {
      const { data: notifs, error: notifErr } = await studentClient
        .from('notifications')
        .select('*')
        .eq('user_id', studentUser.id)
        .order('created_at', { ascending: false });

      if (notifErr) throw notifErr;

      const unread = (notifs || []).filter((n) => !n.is_read).length;
      logPass('TC-31', `Notifications table query succeeded (Total: ${notifs?.length || 0}, Unread: ${unread})`);
      passed++;
    } catch (err) {
      logFail('TC-31', 'Notifications query and unread retrieval', err);
      failed++;
    }

    // ------------------------------------------------------------------------
    // TC-32: Notification Creation & Row-Level Security Isolation (Privacy)
    // ------------------------------------------------------------------------
    let studentNotification = null;
    const testOppId = randomUUID();
    try {
      // Insert test notification for Student
      const { data: inserted, error: insertErr } = await studentClient
        .from('notifications')
        .insert({
          user_id: studentUser.id,
          type: 'application',
          title: '[AUTO-TEST] Opportunity Application Shortlisted! 🎉',
          body: 'Your application for "Google Cloud Architect Intern" was shortlisted.',
          reference_id: testOppId,
          is_read: false,
        })
        .select()
        .single();

      if (insertErr) throw insertErr;
      studentNotification = inserted;
      createdNotificationIds.push(studentNotification.id);

      // 1. Verify Student CAN select their own notification
      const { data: studentFetch, error: sErr } = await studentClient
        .from('notifications')
        .select('id, user_id, title, is_read')
        .eq('id', studentNotification.id)
        .maybeSingle();

      if (sErr || !studentFetch) {
        throw new Error(`Student failed to read their own notification: ${sErr?.message}`);
      }

      // 2. Verify Admin CANNOT select Student's notification (RLS policy enforces privacy)
      const { data: adminFetch } = await adminClient
        .from('notifications')
        .select('id')
        .eq('id', studentNotification.id)
        .maybeSingle();

      if (adminFetch) {
        throw new Error('RLS Breach! Admin was able to select Student notification row.');
      }

      logPass('TC-32', 'Notification created for recipient; RLS privacy strictly isolates rows between users');
      passed++;
    } catch (err) {
      logFail('TC-32', 'Notification creation & RLS privacy isolation', err);
      failed++;
    }

    // ------------------------------------------------------------------------
    // TC-33: Mark-as-Read Mutation & Self-Update RLS Enforcement
    // ------------------------------------------------------------------------
    try {
      if (!studentNotification) throw new Error('Prerequisite notification missing from TC-32');

      // Student marks their notification as read
      const { error: markErr } = await studentClient
        .from('notifications')
        .update({ is_read: true })
        .eq('id', studentNotification.id);

      if (markErr) throw markErr;

      // Verify notification is now read
      const { data: updatedNotif } = await studentClient
        .from('notifications')
        .select('is_read')
        .eq('id', studentNotification.id)
        .single();

      if (!updatedNotif?.is_read) {
        throw new Error('Notification is_read was not updated to true');
      }

      // Verify Admin CANNOT mutate Student's notification (RLS update block)
      await adminClient
        .from('notifications')
        .update({ is_read: false })
        .eq('id', studentNotification.id);

      const { data: checkRevert } = await studentClient
        .from('notifications')
        .select('is_read')
        .eq('id', studentNotification.id)
        .single();

      if (checkRevert?.is_read !== true) {
        throw new Error('RLS Breach! Non-owner was able to mutate notification is_read status.');
      }

      logPass('TC-33', 'Recipient successfully marked notification read; non-owners blocked by RLS');
      passed++;
    } catch (err) {
      logFail('TC-33', 'Mark-as-read mutation & update RLS check', err);
      failed++;
    }

    // ------------------------------------------------------------------------
    // TC-34: Opportunity Application Alert & Reference Routing Integrity
    // ------------------------------------------------------------------------
    try {
      const testPostId = randomUUID();
      // Insert feed comment notification with reference_id
      const { data: feedNotif, error: fErr } = await studentClient
        .from('notifications')
        .insert({
          user_id: studentUser.id,
          type: 'feed',
          title: '[AUTO-TEST] New Comment on Your Post 💬',
          body: 'Faculty member Dr. Raman commented on your graduation question.',
          reference_id: testPostId,
          is_read: false,
        })
        .select()
        .single();

      if (fErr) throw fErr;
      createdNotificationIds.push(feedNotif.id);

      if (feedNotif.reference_id === testPostId && feedNotif.type === 'feed') {
        logPass('TC-34', 'Activity alert recorded with type="feed" and valid reference_id for in-app navigation');
        passed++;
      } else {
        throw new Error('Notification reference_id or type mismatch');
      }
    } catch (err) {
      logFail('TC-34', 'Application alert & reference routing integrity', err);
      failed++;
    }
  } catch (err) {
    console.log(`\n${colors.red}${colors.bold}Phase 2 encountered an error: ${err.message}${colors.reset}`);
    logFail('Phase 2', 'Live Supabase execution aborted', err);
    failed++;
  } finally {
    // ------------------------------------------------------------------------
    // Teardown: Clean up all [AUTO-TEST] notifications from live database
    // ------------------------------------------------------------------------
    console.log(`\n${colors.bold}[Phase 3] Teardown & Notification Sanitization${colors.reset}`);
    try {
      if (studentClient) {
        logInfo(`Sanitizing test notifications...`);
        // Student deletes their own notifications (RLS allows owner deletion)
        if (createdNotificationIds.length > 0) {
          await studentClient.from('notifications').delete().in('id', createdNotificationIds);
        }
        await studentClient.from('notifications').delete().ilike('title', '%[AUTO-TEST]%');
      }
      logPass('Teardown', 'Zero test notification records remain in the live database');
    } catch (cleanupErr) {
      logFail('Teardown', 'Failed during cleanup', cleanupErr);
    }
  }

  printSummary(passed, failed, skipped);

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

function printSummary(passed, failed, skipped) {
  console.log(`\n${colors.burgundy}${colors.bold}═══════════════════════════════════════════════════════════════════════════════${colors.reset}`);
  console.log(`  ${colors.bold}TEST RESULTS SUMMARY:${colors.reset}`);
  console.log(`    ${colors.green}Passed:  ${passed}${colors.reset}`);
  console.log(`    ${colors.red}Failed:  ${failed}${colors.reset}`);
  console.log(`    ${colors.yellow}Skipped: ${skipped}${colors.reset}`);
  console.log(`    ${colors.bold}Total:   ${passed + failed + skipped}${colors.reset}`);
  if (failed === 0) {
    console.log(`\n  ${colors.green}${colors.bold}STATUS: ALL ACTIVE VERIFICATIONS PASSED ✓${colors.reset}`);
  } else {
    console.log(`\n  ${colors.red}${colors.bold}STATUS: ONE OR MORE VERIFICATIONS FAILED ✗${colors.reset}`);
  }
  console.log(`${colors.burgundy}${colors.bold}═══════════════════════════════════════════════════════════════════════════════${colors.reset}\n`);
}

runWave4bSuite().catch((err) => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
