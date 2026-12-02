// Captures a screenshot of every portfolio project into assets/<id>.jpg (the images of the project cards).
// Uses Playwright to open each project and take a capture. Run from LancoliCode/: node tools/capture-projects.js
// (HAL must be serving the sites on port 4101, and Jondi on 4021).

// Playwright: this folder's install if any, otherwise HAL's (playwright-core, driving the system Edge).
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = (() => { try { return require('playwright'); } catch { return require('../../Hal/node_modules/playwright-core'); } })();

// Projects to capture, with their local URLs (through HAL on port 4101)
const captures = [
  { name: 'lancoli', url: 'http://localhost:4101/Lancoli/', viewport: { width: 1600, height: 900 } },
  { name: 'studio', url: 'http://localhost:4101/LancoliStudio/', viewport: { width: 1600, height: 900 } },
  { name: 'jondi', url: 'http://localhost:4021/', viewport: { width: 1600, height: 900 } },
  { name: 'jardin', url: 'http://localhost:4101/JardinDeDemain/temps-au-jardin.html', viewport: { width: 1600, height: 900 } },
  { name: 'survie', url: 'http://localhost:4101/JardinDeDemain/calculateur-survie-alimentaire.html', viewport: { width: 1600, height: 900 } },
  { name: 'archive', url: 'http://localhost:4101/ArchiveBotanique/', viewport: { width: 1600, height: 900 } },
  { name: 'hal', url: 'http://localhost:4100/', viewport: { width: 1600, height: 900 }, hide: '.alerts, .notice' },
  { name: 'code', url: 'http://localhost:4101/LancoliCode/', viewport: { width: 1600, height: 900 } },
];

async function captureProjects() {
  console.log('🎬 Starting captures...\n');

  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const assetsDir = path.join(__dirname, '..', 'assets');

  // Check that the assets directory exists
  try {
    await fs.access(assetsDir);
  } catch {
    console.error(`❌ The assets folder does not exist: ${assetsDir}`);
    await browser.close();
    return;
  }

  let succeeded = 0;
  let failed = 0;

  for (const project of captures) {
    const page = await browser.newPage({ viewport: project.viewport });
    const file = path.join(assetsDir, `${project.name}.jpg`);

    try {
      console.log(`📸 Capturing ${project.name}...`);
      console.log(`   URL: ${project.url}`);

      // Load the page with a 30s timeout
      await page.goto(project.url, { waitUntil: 'networkidle', timeout: 30000 });

      // Hide transient overlays (local alerts) that would look broken on a public card
      if (project.hide) await page.addStyleTag({ content: project.hide + ' { display: none !important; }' });

      // Wait for animations to finish
      await page.waitForTimeout(1500);

      // Capture as JPEG, quality 85
      await page.screenshot({
        path: file,
        type: 'jpeg',
        quality: 85,
        fullPage: false,
      });

      // Check the file size
      const stats = await fs.stat(file);
      const sizeKb = Math.round(stats.size / 1024);
      console.log(`   ✓ ${project.name}.jpg written (${sizeKb} KB)\n`);
      succeeded++;

    } catch (err) {
      console.error(`   ✗ Failed for ${project.name}: ${err.message}\n`);
      failed++;
    } finally {
      await page.close();
    }
  }

  await browser.close();

  console.log(`\n✨ Done: ${succeeded} capture${succeeded > 1 ? 's' : ''} succeeded`);
  if (failed > 0) {
    console.log(`⚠️  ${failed} failure${failed > 1 ? 's' : ''}`);
  }
}

// Run captures
captureProjects().catch((err) => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
