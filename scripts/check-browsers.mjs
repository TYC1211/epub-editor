import { chromium, firefox, webkit } from '@playwright/test';

let failed = false;
for (const [name, type] of Object.entries({ chromium, firefox, webkit })) {
  try {
    const browser = await type.launch();
    let version;
    try {
      version = browser.version();
    } finally {
      await browser.close();
    }
    console.log(`${name}: ready (${version})`);
  } catch (error) {
    failed = true;
    console.error(`${name}: ${error.message.split('\n')[0]}`);
  }
}

if (failed) {
  console.error('Browser preflight failed. If browser files are missing, run: npx playwright install chromium firefox webkit');
  process.exitCode = 1;
}
